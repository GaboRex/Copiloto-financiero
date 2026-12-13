-- Presupuestos: cuenta de la que sale el dinero y notas con links por partida.
--
-- * budgets.account_id: cuenta propia opcional (misma persona, por la clave compuesta).
-- * budget_items.note y budget_items.links: texto libre y hasta 5 links http(s).
--
-- En lugar de copiar de nuevo las funciones grandes, las versiones anteriores se
-- renombran a *_base y se envuelven: primero hacen todo lo de siempre y luego se
-- guardan o añaden estos campos. Si una migración futura redefine apply_changes o
-- get_finance_state completas, debe incluir estos campos o volver a envolverlas.

alter table public.budgets add column if not exists account_id text;
alter table public.budget_items add column if not exists note text not null default '';
alter table public.budget_items add column if not exists links jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'budgets_account_fk') then
    alter table public.budgets add constraint budgets_account_fk foreign key (account_id, user_id) references public.accounts(id, user_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'budget_items_note_len') then
    alter table public.budget_items add constraint budget_items_note_len check (length(note) <= 1000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'budget_items_links_shape') then
    alter table public.budget_items add constraint budget_items_links_shape check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 5);
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'finance_private' and p.proname = 'apply_changes_base') then
    alter function finance_private.apply_changes(uuid, jsonb) rename to apply_changes_base;
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'get_finance_state_base') then
    alter function public.get_finance_state() rename to get_finance_state_base;
  end if;
end $$;

-- Solo links web, sin espacios y de largo razonable.
create or replace function finance_private.clean_links(value jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(link order by idx), '[]'::jsonb)
  from (
    select link, idx from jsonb_array_elements_text(case when jsonb_typeof(value) = 'array' then value else '[]'::jsonb end) with ordinality as l(link, idx)
    where link ~* '^https?://[^\s]+$' and length(link) <= 500
    order by idx limit 5
  ) x
$$;

create or replace function finance_private.apply_changes(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare b jsonb; bi jsonb;
begin
  perform finance_private.apply_changes_base(u, p);
  for b in select value from jsonb_array_elements(coalesce(p#>'{upsert,budgets}', '[]')) loop
    update public.budgets set account_id = nullif(b->>'accountId', '') where user_id = u and id = b->>'id';
    for bi in select value from jsonb_array_elements(coalesce(b->'items', '[]')) loop
      update public.budget_items set note = left(btrim(coalesce(bi->>'note', '')), 1000), links = finance_private.clean_links(bi->'links')
        where user_id = u and id = bi->>'id';
    end loop;
  end loop;
end $$;

create or replace function public.get_finance_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); result jsonb;
begin
  result := public.get_finance_state_base();
  return jsonb_set(result, '{state,budgets}', coalesce((
    select jsonb_agg(bg || jsonb_build_object(
      'accountId', b.account_id,
      'items', coalesce((select jsonb_agg(it || jsonb_build_object('note', coalesce(i.note, ''), 'links', coalesce(i.links, '[]'::jsonb)) order by ord)
        from jsonb_array_elements(bg->'items') with ordinality as x(it, ord)
        left join public.budget_items i on i.user_id = u and i.id = it->>'id'), '[]'::jsonb)) order by pos)
    from jsonb_array_elements(result#>'{state,budgets}') with ordinality as y(bg, pos)
    left join public.budgets b on b.user_id = u and b.id = bg->>'id'), '[]'::jsonb));
end $$;

revoke all on all functions in schema finance_private from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on all functions in schema finance_private from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on all functions in schema finance_private from authenticated'; end if;
end $$;
revoke all on function public.get_finance_state_base() from public, anon, authenticated;
revoke all on function public.get_finance_state() from public, anon;
grant execute on function public.get_finance_state() to authenticated;
