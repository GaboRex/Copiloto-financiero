-- Conflicto de revisión sin reintentos infinitos.
--
-- Las RPC de guardado rechazaban una revisión vieja con SQLSTATE 40001
-- (serialization_failure). PostgREST trata ese código como un fallo transitorio
-- y reintenta la transacción automáticamente, sin límite: una sola petición con
-- revisión vieja quedaba repitiéndose cada segundo en el servidor (miles de
-- errores "concurrent update" y CPU alta). Ahora se usa PT409, que PostgREST
-- devuelve como HTTP 409 sin reintentar; la app ya recarga y reaplica una vez.
-- Las funciones son idénticas a sus últimas versiones salvo ese código de error.

create or replace function public.apply_finance_changes(p_changes jsonb, p_expected_revision bigint, p_operation_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); r jsonb; next_revision bigint;
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  if p_operation_id is null or length(p_operation_id) = 0 or length(p_operation_id) > 200 then
    raise exception 'operation id required' using errcode = '22023';
  end if;
  select result into r from public.applied_operations where user_id = u and operation_id = p_operation_id;
  if found then return r || jsonb_build_object('balances', finance_private.account_balances(u), 'replayed', true); end if;

  insert into public.profiles(user_id) values (u) on conflict do nothing;
  perform 1 from public.profiles where user_id = u and data_revision = p_expected_revision for update;
  if not found then raise exception 'concurrent update' using errcode = 'PT409', hint = 'Recarga los datos y vuelve a intentarlo.'; end if;

  perform finance_private.apply_changes(u, coalesce(p_changes, '{}'::jsonb));
  update public.profiles set data_revision = data_revision + 1, updated_at = now() where user_id = u returning data_revision into next_revision;

  r := jsonb_build_object('revision', next_revision);
  insert into public.applied_operations(user_id, operation_id, result) values (u, p_operation_id, r);
  delete from public.applied_operations where user_id = u and created_at < now() - interval '30 days';
  return r || jsonb_build_object('balances', finance_private.account_balances(u));
end $$;

create or replace function public.apply_finance_state(p_state jsonb, p_expected_revision bigint, p_operation_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); changes jsonb; next_revision bigint;
begin
  if u is null then raise exception 'authentication required' using errcode = '28000'; end if;
  perform 1 from public.applied_operations where user_id = u and operation_id = p_operation_id;
  if found then return public.get_finance_state(); end if;

  insert into public.profiles(user_id) values (u) on conflict do nothing;
  perform 1 from public.profiles where user_id = u and data_revision = p_expected_revision for update;
  if not found then raise exception 'concurrent update' using errcode = 'PT409', hint = 'Recarga los datos y vuelve a intentarlo.'; end if;

  changes := jsonb_build_object(
    'profile', p_state->'profile',
    'settings', jsonb_build_object('emergencyFund', p_state->'emergencyFund', 'financialSettings', p_state->'financialSettings',
      'sectionGuidesSeen', p_state->'sectionGuidesSeen', 'currencyHistory', p_state->'currencyHistory'),
    'upsert', jsonb_build_object(
      'accounts', coalesce(p_state->'accounts', '[]'), 'goals', coalesce(p_state->'goals', '[]'),
      'transactions', coalesce(p_state->'transactions', '[]'), 'debts', coalesce(p_state->'debts', '[]'),
      'recurringExpenses', coalesce(p_state->'recurringExpenses', '[]'), 'recurringIncomes', coalesce(p_state->'recurringIncomes', '[]'),
      'savingsContributions', coalesce(p_state->'savingsContributions', '[]'), 'budgets', coalesce(p_state->'budgets', '[]')),
    'remove', jsonb_build_object(
      'accounts', (select coalesce(jsonb_agg(x.id), '[]') from public.accounts x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'accounts', '[]')) s where s->>'id' = x.id)),
      'budgets', (select coalesce(jsonb_agg(x.id), '[]') from public.budgets x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'budgets', '[]')) s where s->>'id' = x.id)),
      'goals', (select coalesce(jsonb_agg(x.id), '[]') from public.goals x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'goals', '[]')) s where s->>'id' = x.id)),
      'transactions', (select coalesce(jsonb_agg(x.id), '[]') from public.transactions x where x.user_id = u and x.deleted_at is null
        and x.origin <> 'migration_balance'
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'transactions', '[]')) s where s->>'id' = x.id)),
      'debts', (select coalesce(jsonb_agg(x.id), '[]') from public.debts x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'debts', '[]')) s where s->>'id' = x.id)),
      'recurring', (select coalesce(jsonb_agg(x.id), '[]') from public.recurring_transactions x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'recurringExpenses', '[]') || coalesce(p_state->'recurringIncomes', '[]')) s where s->>'id' = x.id)),
      'savingsContributions', (select coalesce(jsonb_agg(x.id), '[]') from public.savings_contributions x where x.user_id = u and x.deleted_at is null
        and not exists (select 1 from jsonb_array_elements(coalesce(p_state->'savingsContributions', '[]')) s where s->>'id' = x.id))));

  perform finance_private.apply_changes(u, changes);
  perform finance_private.reconcile_balances(u, p_state->'accounts');
  update public.profiles set data_revision = data_revision + 1, updated_at = now() where user_id = u returning data_revision into next_revision;
  insert into public.applied_operations(user_id, operation_id, result) values (u, p_operation_id, jsonb_build_object('revision', next_revision));
  return public.get_finance_state();
end $$;

revoke all on function public.apply_finance_changes(jsonb, bigint, text) from public, anon;
revoke all on function public.apply_finance_state(jsonb, bigint, text) from public, anon, authenticated;
grant execute on function public.apply_finance_changes(jsonb, bigint, text) to authenticated;
