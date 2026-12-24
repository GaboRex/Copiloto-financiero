-- Planes de ahorro: cada plan (tabla goals) puede tener una cuenta de Ahorros asociada.
-- El avance del plan es el saldo de esa cuenta; la app lo calcula y aplica la regla de una
-- cuenta por plan.
--
-- Aplicar ANTES de publicar la versión de la app que asocia cuentas: sin esta columna la
-- asociación no se guarda. Solo añade una columna opcional y no cambia datos existentes.
--
-- apply_changes y get_finance_state son los envoltorios de 202612130001 (campos de
-- presupuestos) más linkedAccountId en los planes.

alter table public.goals add column if not exists account_id text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'goals_account_fk') then
    alter table public.goals add constraint goals_account_fk foreign key (account_id, user_id) references public.accounts(id, user_id) on delete restrict;
  end if;
end $$;

create or replace function finance_private.apply_changes(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare b jsonb; bi jsonb; g jsonb;
begin
  perform finance_private.apply_changes_base(u, p);
  for b in select value from jsonb_array_elements(coalesce(p#>'{upsert,budgets}', '[]')) loop
    update public.budgets set account_id = nullif(b->>'accountId', '') where user_id = u and id = b->>'id';
    for bi in select value from jsonb_array_elements(coalesce(b->'items', '[]')) loop
      update public.budget_items set note = left(btrim(coalesce(bi->>'note', '')), 1000), links = finance_private.clean_links(bi->'links')
        where user_id = u and id = bi->>'id';
    end loop;
  end loop;
  for g in select value from jsonb_array_elements(coalesce(p#>'{upsert,goals}', '[]')) loop
    -- Una versión anterior de la app no envía el campo: en ese caso se conserva.
    if g ? 'linkedAccountId' then
      update public.goals set account_id = nullif(g->>'linkedAccountId', '') where user_id = u and id = g->>'id';
    end if;
  end loop;
end $$;

create or replace function public.get_finance_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); result jsonb;
begin
  result := public.get_finance_state_base();
  result := jsonb_set(result, '{state,budgets}', coalesce((
    select jsonb_agg(bg || jsonb_build_object(
      'accountId', b.account_id,
      'items', coalesce((select jsonb_agg(it || jsonb_build_object('note', coalesce(i.note, ''), 'links', coalesce(i.links, '[]'::jsonb)) order by ord)
        from jsonb_array_elements(bg->'items') with ordinality as x(it, ord)
        left join public.budget_items i on i.user_id = u and i.id = it->>'id'), '[]'::jsonb)) order by pos)
    from jsonb_array_elements(result#>'{state,budgets}') with ordinality as y(bg, pos)
    left join public.budgets b on b.user_id = u and b.id = bg->>'id'), '[]'::jsonb));
  return jsonb_set(result, '{state,goals}', coalesce((
    select jsonb_agg(go || jsonb_build_object('linkedAccountId', t.account_id) order by pos)
    from jsonb_array_elements(result#>'{state,goals}') with ordinality as z(go, pos)
    left join public.goals t on t.user_id = u and t.id = go->>'id'), '[]'::jsonb));
end $$;

revoke all on function finance_private.apply_changes(uuid, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function finance_private.apply_changes(uuid, jsonb) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function finance_private.apply_changes(uuid, jsonb) from authenticated'; end if;
end $$;
revoke all on function public.get_finance_state() from public, anon;
grant execute on function public.get_finance_state() to authenticated;
