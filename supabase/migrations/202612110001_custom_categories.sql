-- Categorías personalizables por usuario.
--
-- * custom_categories: categorías de ingreso o gasto creadas por el usuario
--   ({id, name, type, color}).
-- * removed_category_ids: categorías predeterminadas que el usuario quitó.
-- Las predeterminadas viven en el cliente; aquí solo se guarda la diferencia.
-- Se leen y escriben con RPC propias para no redefinir get_finance_state ni
-- apply_finance_changes. La regla "no eliminar una categoría con movimientos"
-- también se comprueba aquí, no solo en la app.

alter table public.user_financial_settings add column if not exists custom_categories jsonb not null default '[]';
alter table public.user_financial_settings add column if not exists removed_category_ids text[] not null default '{}';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_financial_settings_custom_categories_array') then
    alter table public.user_financial_settings add constraint user_financial_settings_custom_categories_array
      check (jsonb_typeof(custom_categories) = 'array' and jsonb_array_length(custom_categories) <= 100);
  end if;
end $$;

create or replace function public.get_category_settings() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); s public.user_financial_settings;
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  insert into public.user_financial_settings(user_id) values (u) on conflict do nothing;
  select * into s from public.user_financial_settings where user_id = u;
  return jsonb_build_object('customCategories', s.custom_categories, 'removedCategoryIds', to_jsonb(s.removed_category_ids));
end $$;

create or replace function public.save_category_settings(p_custom jsonb, p_removed jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); clean jsonb; removed text[]; old_custom_ids text[]; old_removed text[]; dropped text[];
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if jsonb_typeof(coalesce(p_custom, '[]')) <> 'array' or jsonb_typeof(coalesce(p_removed, '[]')) <> 'array' then
    raise exception 'categories must be arrays' using errcode = '22023';
  end if;
  removed := array(select distinct x from jsonb_array_elements_text(coalesce(p_removed, '[]')) x where length(x) between 1 and 80);

  -- Solo se guardan los campos conocidos, con nombre y tipo válidos.
  select coalesce(jsonb_agg(jsonb_build_object('id', c->>'id', 'name', left(btrim(c->>'name'), 40), 'type', c->>'type',
      'color', coalesce(c->>'color', '#3D7A72'))), '[]')
    into clean
    from jsonb_array_elements(coalesce(p_custom, '[]')) c
    where length(coalesce(c->>'id', '')) between 1 and 80 and length(btrim(coalesce(c->>'name', ''))) > 0
      and c->>'type' in ('gasto', 'ingreso');
  if jsonb_array_length(clean) > 100 then raise exception 'too many categories' using errcode = '22023'; end if;

  insert into public.user_financial_settings(user_id) values (u) on conflict do nothing;
  select array(select x->>'id' from jsonb_array_elements(s.custom_categories) x), s.removed_category_ids
    into old_custom_ids, old_removed from public.user_financial_settings s where s.user_id = u for update;
  -- Categorías que desaparecen con este cambio: una propia borrada o una predeterminada quitada.
  dropped := array(select unnest(old_custom_ids) except select x->>'id' from jsonb_array_elements(clean) x)
          || array(select unnest(removed) except select unnest(old_removed));
  if exists (select 1 from public.transactions t where t.user_id = u and t.deleted_at is null and t.category_code = any(dropped))
     or exists (select 1 from public.recurring_transactions r where r.user_id = u and r.deleted_at is null and r.category_code = any(dropped)) then
    raise exception 'category in use' using errcode = '23503';
  end if;

  update public.user_financial_settings
    set custom_categories = clean,
        removed_category_ids = removed,
        updated_at = now()
    where user_id = u;
  return public.get_category_settings();
end $$;

revoke all on function public.get_category_settings() from public, anon;
revoke all on function public.save_category_settings(jsonb, jsonb) from public, anon;
grant execute on function public.get_category_settings() to authenticated;
grant execute on function public.save_category_settings(jsonb, jsonb) to authenticated;
