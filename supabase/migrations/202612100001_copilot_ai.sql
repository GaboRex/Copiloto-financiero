-- Copiloto con IA: cuota diaria de preguntas por persona.
--
-- * copilot_usage: cuántas preguntas hizo cada persona cada día (hora de Bolivia).
--   No guarda preguntas ni respuestas, solo el contador.
-- * claim_copilot_question(): suma una pregunta al día de hoy y devuelve el total.
--   La llama la Edge Function copilot-chat con el token de la persona; la función
--   decide el límite. Llamarla directamente solo gasta la cuota propia.

create table if not exists public.copilot_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  questions integer not null default 0,
  primary key (user_id, day)
);

alter table public.copilot_usage enable row level security;
revoke all on public.copilot_usage from anon;
revoke insert, update, delete, truncate on public.copilot_usage from authenticated;
grant select on public.copilot_usage to authenticated;
drop policy if exists copilot_usage_select_own on public.copilot_usage;
create policy copilot_usage_select_own on public.copilot_usage for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.claim_copilot_question()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  today date := (now() at time zone 'America/La_Paz')::date;
  used integer;
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  insert into public.copilot_usage(user_id, day, questions) values (u, today, 1)
  on conflict (user_id, day) do update set questions = public.copilot_usage.questions + 1
  returning questions into used;
  -- Solo se conserva el último mes.
  delete from public.copilot_usage where user_id = u and day < today - 31;
  return used;
end $$;

revoke all on function public.claim_copilot_question() from public, anon;
grant execute on function public.claim_copilot_question() to authenticated;
