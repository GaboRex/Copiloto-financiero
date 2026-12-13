-- Presupuestos compartidos por link de solo lectura.
--
-- * budget_shares: un link activo por presupuesto. El token es aleatorio (244 bits)
--   y es lo único que permite leerlo; dejar de compartir lo anula para siempre.
-- * get_shared_budget(token) es pública (anon): devuelve solo el plan (nombre,
--   fechas, partidas con lo planificado, lo gastado, notas y links) y el primer
--   nombre de quien comparte. Nunca cuentas, saldos ni movimientos.

create table if not exists public.budget_shares (
  user_id uuid not null references auth.users(id) on delete cascade,
  budget_id text not null,
  token text not null unique check (length(token) >= 40),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, token),
  foreign key (budget_id, user_id) references public.budgets(id, user_id) on delete cascade
);
create unique index if not exists budget_shares_one_active_idx on public.budget_shares(user_id, budget_id) where revoked_at is null;

alter table public.budget_shares enable row level security;
revoke all on public.budget_shares from anon;
revoke insert, update, delete, truncate on public.budget_shares from authenticated;
grant select on public.budget_shares to authenticated;
drop policy if exists budget_shares_select_own on public.budget_shares;
create policy budget_shares_select_own on public.budget_shares for select to authenticated using ((select auth.uid()) = user_id);

-- Crea (o devuelve) el link activo de un presupuesto propio.
create or replace function public.share_budget(p_budget_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); existing text; fresh text;
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  perform 1 from public.budgets where user_id = u and id = p_budget_id and deleted_at is null;
  if not found then raise exception 'budget not found' using errcode = 'P0002'; end if;
  select token into existing from public.budget_shares where user_id = u and budget_id = p_budget_id and revoked_at is null;
  if existing is not null then return existing; end if;
  fresh := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.budget_shares(user_id, budget_id, token) values (u, p_budget_id, fresh);
  return fresh;
end $$;

create or replace function public.unshare_budget(p_budget_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  update public.budget_shares set revoked_at = now() where user_id = u and budget_id = p_budget_id and revoked_at is null;
end $$;

create or replace function public.get_shared_budget(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.budget_shares; b public.budgets; owner text; spent_total bigint;
begin
  if p_token is null or length(p_token) < 40 then return null; end if;
  select * into s from public.budget_shares where token = p_token and revoked_at is null;
  if not found then return null; end if;
  select * into b from public.budgets where user_id = s.user_id and id = s.budget_id and deleted_at is null;
  if not found then return null; end if;
  select split_part(btrim(display_name), ' ', 1) into owner from public.profiles where user_id = s.user_id;
  select coalesce(sum(amount_minor), 0)::bigint into spent_total from public.transactions
    where user_id = s.user_id and budget_id = b.id and transaction_type = 'gasto' and deleted_at is null;
  return jsonb_build_object(
    'name', b.name, 'startDate', b.start_on, 'endDate', b.end_on, 'status', b.status, 'currency', b.currency,
    'owner', nullif(owner, ''), 'spent', public.from_minor(spent_total),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'name', i.name, 'planned', public.from_minor(i.planned_minor), 'note', i.note, 'links', i.links,
        'spent', public.from_minor(coalesce((select sum(t.amount_minor)::bigint from public.transactions t
          where t.user_id = s.user_id and t.budget_id = b.id and t.budget_item_id = i.id and t.transaction_type = 'gasto' and t.deleted_at is null), 0)))
      order by i.position, i.created_at)
      from public.budget_items i where i.user_id = s.user_id and i.budget_id = b.id and i.deleted_at is null), '[]'::jsonb));
end $$;

revoke all on function public.share_budget(text) from public, anon;
revoke all on function public.unshare_budget(text) from public, anon;
revoke all on function public.get_shared_budget(text) from public;
grant execute on function public.share_budget(text) to authenticated;
grant execute on function public.unshare_budget(text) to authenticated;
grant execute on function public.get_shared_budget(text) to anon, authenticated;
