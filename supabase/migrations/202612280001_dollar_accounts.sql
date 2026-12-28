-- Cuentas en dólares: el saldo y los montos de esas cuentas se guardan en dólares, y cada
-- movimiento recuerda su valor en la moneda principal el día en que se registró (baseAmount).
--
-- Aplicar ANTES de publicar la versión de la app que permite crear cuentas en dólares: sin
-- esta columna ese valor no se guarda y los gastos pasados cambiarían con la cotización.
-- Se puede ejecutar más de una vez. No cambia importes existentes.

alter table public.transactions add column if not exists base_amount_minor bigint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_base_amount_check') then
    alter table public.transactions add constraint transactions_base_amount_check check (base_amount_minor is null or base_amount_minor > 0);
  end if;
end $$;

-- Antes de esta versión no había cuentas en otra moneda: si una difiere de la principal es
-- porque se cambió la moneda "sin conversión", y sus importes ya se leen en la principal.
update public.accounts a set currency = p.primary_currency
  from public.profiles p
  where p.user_id = a.user_id and a.currency <> p.primary_currency and a.created_at < '2026-12-28 16:00:00+00';

-- Los envoltorios de 202612240001 pasan a ser una capa interna y aquí se añade baseAmount.
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'finance_private' and p.proname = 'apply_changes_plans') then
    alter function finance_private.apply_changes(uuid, jsonb) rename to apply_changes_plans;
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_finance_state_plans') then
    alter function public.get_finance_state() rename to get_finance_state_plans;
  end if;
end $$;

create or replace function finance_private.apply_changes(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  perform finance_private.apply_changes_plans(u, p);
  -- La moneda del movimiento es la de su cuenta.
  update public.transactions t set
      currency = a.currency,
      base_amount_minor = case when a.currency <> pr.primary_currency then finance_private.minor_or_null(x.value->>'baseAmount') end
    from jsonb_array_elements(coalesce(p#>'{upsert,transactions}', '[]')) x, public.accounts a, public.profiles pr
    where t.user_id = u and t.id = x.value->>'id' and a.user_id = u and a.id = t.account_id and pr.user_id = u;
  update public.transaction_entries e set currency = t.currency
    from public.transactions t
    where e.user_id = u and t.user_id = u and t.id = e.transaction_id and e.currency <> t.currency
      and t.id in (select x.value->>'id' from jsonb_array_elements(coalesce(p#>'{upsert,transactions}', '[]')) x);
end $$;

create or replace function public.get_finance_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); result jsonb;
begin
  result := public.get_finance_state_plans();
  if not exists (select 1 from public.transactions where user_id = u and base_amount_minor is not null and deleted_at is null) then
    return result;
  end if;
  return jsonb_set(result, '{state,transactions}', coalesce((
    select jsonb_agg(case when t.base_amount_minor is null then tx else tx || jsonb_build_object('baseAmount', public.from_minor(t.base_amount_minor)) end order by pos)
    from jsonb_array_elements(result#>'{state,transactions}') with ordinality as z(tx, pos)
    left join public.transactions t on t.user_id = u and t.id = tx->>'id'), '[]'::jsonb));
end $$;

-- Los presupuestos se planifican en la moneda principal: lo gastado en dólares suma por su
-- valor en ella, tanto en el enlace compartido como en los avisos push.
do $$
declare f regprocedure; before_text text; after_text text;
begin
  foreach f in array array['public.get_shared_budget(text)'::regprocedure, 'public.claim_due_push_reminders(timestamptz)'::regprocedure] loop
    before_text := pg_get_functiondef(f);
    continue when position('base_amount_minor' in before_text) > 0;
    after_text := regexp_replace(before_text, 'sum\((t\.|x\.)?amount_minor\)', 'sum(coalesce(\1base_amount_minor, \1amount_minor))', 'g');
    if after_text = before_text then raise exception 'no se encontró la suma por actualizar en %', f; end if;
    execute after_text;
  end loop;
end $$;

revoke all on function finance_private.apply_changes(uuid, jsonb) from public;
revoke all on function finance_private.apply_changes_plans(uuid, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function finance_private.apply_changes(uuid, jsonb) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function finance_private.apply_changes(uuid, jsonb) from authenticated'; end if;
end $$;
revoke all on function public.get_finance_state_plans() from public, anon, authenticated;
revoke all on function public.get_finance_state() from public, anon;
grant execute on function public.get_finance_state() to authenticated;
