-- Análisis personalizable: tarjetas que cada usuario decidió ocultar.
--
-- Solo añade una columna con valor por defecto y dos RPC propias; no cambia datos
-- existentes ni redefine otras funciones. Los ids de las tarjetas viven en el
-- cliente (src/services/financial/analysisCards.js), que ignora los que no conoce.

alter table public.user_financial_settings add column if not exists hidden_analysis_cards text[] not null default '{}';

create or replace function public.get_analysis_preferences() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); hidden text[];
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  select s.hidden_analysis_cards into hidden from public.user_financial_settings s where s.user_id = u;
  return jsonb_build_object('hiddenCards', to_jsonb(coalesce(hidden, '{}'::text[])));
end $$;

create or replace function public.save_analysis_preferences(p_hidden jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); hidden text[];
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if jsonb_typeof(coalesce(p_hidden, '[]')) <> 'array' then
    raise exception 'hidden cards must be an array' using errcode = '22023';
  end if;
  hidden := array(select distinct x from jsonb_array_elements_text(coalesce(p_hidden, '[]')) x where length(x) between 1 and 60 order by x);
  if cardinality(hidden) > 50 then raise exception 'too many cards' using errcode = '22023'; end if;
  insert into public.user_financial_settings(user_id, hidden_analysis_cards) values (u, hidden)
    on conflict (user_id) do update set hidden_analysis_cards = excluded.hidden_analysis_cards, updated_at = now();
  return public.get_analysis_preferences();
end $$;

revoke all on function public.get_analysis_preferences() from public, anon;
revoke all on function public.save_analysis_preferences(jsonb) from public, anon;
grant execute on function public.get_analysis_preferences() to authenticated;
grant execute on function public.save_analysis_preferences(jsonb) to authenticated;
