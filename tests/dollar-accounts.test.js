// Cuentas en dólares: valor diario del saldo, valor fijo de lo ya registrado y traspasos entre monedas.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buildEmptyState } from "../src/data/mockData.js";
import { financeReducer } from "../src/context/financeReducer.js";
import { getBalanceWithCarryover, getSavingsBalance, getTotalBalance, summarizePeriod } from "../src/services/financial/calculations.js";
import { lastLedgerRate, toBaseState } from "../src/services/financial/currency.js";
import { buyRateDaysAgo, parseDollarRates, typicalRates } from "../src/services/market/dollarRates.js";
import { migrateState } from "../src/services/migrations.js";
import { createSupabaseFinanceRepository } from "../src/repositories/supabaseFinanceRepository.js";
import { importableAccounts, transferOptions } from "../src/services/import/statementReview.js";
import { addUser, createSandbox, rpc } from "./helpers/supabaseSandbox.js";

const at = (rate) => ({ usdRate: rate });
const run = (state, ...actions) => actions.reduce(financeReducer, state);
const create = (id, currency, balance, type = "ahorro", rate = 10) => ({ type: "CREATE_ACCOUNT", payload: { id, name: id, type, balance, currency, openingDate: "2026-12-29", createdAt: "2026-12-29T12:00:00Z" }, meta: at(rate) });
const move = (id, type, amount, accountId, rate) => ({ type: "ADD_TRANSACTION", payload: { id, type, amount, accountId, description: id, category: type === "gasto" ? "compras" : "extra", date: "2026-12-30" }, meta: at(rate) });
const balance = (state, id) => state.accounts.find((account) => account.id === id).balance;
const tx = (state, id) => state.transactions.find((item) => item.id === id);
const base = () => run(buildEmptyState(), create("bisa", "BOB", 5000), create("usd", "USD", 100));
const DEC = [new Date(2026, 11, 1), new Date(2026, 11, 31)];

test("el saldo en dólares vale según el cambio del día y el libro no se toca", () => {
  const state = base();
  assert.equal(balance(state, "usd"), 100);
  assert.equal(getTotalBalance(toBaseState(state, 10)), 6000);
  assert.equal(getTotalBalance(toBaseState(state, 11.18)), 6118);
  assert.equal(balance(state, "usd"), 100);
});

test("un gasto en dólares conserva su valor del día aunque cambie la cotización", () => {
  const state = run(base(), move("libro", "gasto", 20, "usd", 11));
  assert.equal(balance(state, "usd"), 80);
  assert.equal(tx(state, "libro").baseAmount, 220);
  for (const rate of [10, 15]) assert.equal(summarizePeriod(toBaseState(state, rate), ...DEC).gastos, 220);
});

test("editar el monto mantiene el cambio original; pasarlo a otra cuenta lo descarta", () => {
  const state = run(base(), move("libro", "gasto", 20, "usd", 11));
  const edited = financeReducer(state, { type: "UPDATE_TRANSACTION", payload: { id: "libro", amount: 30 }, meta: at(14) });
  assert.equal(tx(edited, "libro").baseAmount, 330);
  assert.equal(balance(edited, "usd"), 70);
  const moved = financeReducer(edited, { type: "UPDATE_TRANSACTION", payload: { id: "libro", accountId: "bisa" }, meta: at(14) });
  assert.equal(tx(moved, "libro").baseAmount, undefined);
  assert.deepEqual([balance(moved, "usd"), balance(moved, "bisa")], [100, 4970]);
  const back = financeReducer(moved, { type: "UPDATE_TRANSACTION", payload: { id: "libro", accountId: "usd" }, meta: at(14) });
  assert.equal(tx(back, "libro").baseAmount, 420);
});

test("comprar dólares con un traspaso registra los dos montos y no crea ingreso ni gasto", () => {
  const start = run(base(), create("ahorro", "USD", 0, "reserva_ahorro"));
  const state = financeReducer(start, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", date: "2026-12-30", destinations: [{ toAccountId: "ahorro", amount: 1199, toAmount: 100 }] }, meta: at(11) });
  assert.deepEqual([balance(state, "bisa"), balance(state, "ahorro")], [3801, 100]);
  const valued = toBaseState(state, 11);
  assert.equal(getSavingsBalance(valued), 1100);
  const month = getBalanceWithCarryover(valued, ...DEC);
  assert.equal(month.aAhorros, 1199);
  assert.equal(month.gastos, 0);
  assert.equal(month.balance, 3801 + 1100, "coincide con el valor de hoy de las cuentas de uso diario");
  const undone = financeReducer(state, { type: "DELETE_TRANSFER", payload: state.transactions[0].transferGroupId });
  assert.deepEqual([balance(undone, "bisa"), balance(undone, "ahorro")], [5000, 0]);
});

test("vender dólares, y pasar entre dos cuentas en dólares", () => {
  const send = (fromAccountId, leg) => ({ type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId, destinations: [leg] }, meta: at(10) });
  const sold = financeReducer(base(), send("usd", { toAccountId: "bisa", amount: 50, toAmount: 540 }));
  assert.deepEqual([balance(sold, "usd"), balance(sold, "bisa")], [50, 5540]);
  const two = run(base(), create("caja", "USD", 0, "reserva_ahorro"), send("usd", { toAccountId: "caja", amount: 40 }));
  assert.deepEqual([balance(two, "usd"), balance(two, "caja")], [60, 40]);
  const start = base();
  assert.equal(financeReducer(start, send("bisa", { toAccountId: "usd", amount: 100 })), start, "sin el monto que llega no se guarda");
});

test("sin cotización usa el último cambio del libro y, si no hay, no inventa un valor", () => {
  assert.equal(lastLedgerRate(run(base(), move("libro", "gasto", 20, "usd", 11))), 11);
  const blind = run(buildEmptyState(), create("bisa", "BOB", 50), create("usd", "USD", 100, "ahorro", null));
  assert.equal(lastLedgerRate(blind), null);
  assert.equal(getTotalBalance(toBaseState(blind, null)), 50);
});

test("la moneda de una cuenta no cambia al editarla y la principal queda fija si hay dólares", () => {
  const state = base();
  const edited = financeReducer(state, { type: "UPDATE_ACCOUNT_METADATA", payload: { id: "usd", name: "Caja", currency: "BOB" } });
  assert.equal(edited.accounts[1].currency, "USD");
  assert.equal(financeReducer(state, { type: "UPDATE_PROFILE_AND_CURRENCY", payload: { profile: {}, currency: "USD" } }), state);
  const onlyBs = run(buildEmptyState(), create("bisa", "BOB", 10));
  const switched = financeReducer(onlyBs, { type: "UPDATE_PROFILE_AND_CURRENCY", payload: { profile: {}, currency: "USD" } });
  assert.equal(switched.accounts[0].currency, "USD");
  assert.equal(toBaseState(switched, 11), switched);
});

test("una deuda en bolivianos no se paga con el número de una cuenta en dólares", () => {
  const state = financeReducer(base(), { type: "ADD_DEBT", payload: { id: "d", name: "Préstamo", balance: 500, installment: 100 } });
  assert.equal(financeReducer(state, { type: "PAY_DEBT", payload: { id: "d", amount: 50, accountId: "usd" } }), state);
});

test("cuentas antiguas con otra moneda siguen leyéndose en la principal", () => {
  const state = migrateState({ ...buildEmptyState(), accounts: [{ id: "a", type: "ahorro", currency: "USD", balance: 100, createdAt: "2026-10-01T00:00:00Z" }, { id: "b", type: "ahorro", currency: "USD", balance: 100, createdAt: "2026-12-29T00:00:00Z" }] });
  assert.deepEqual(state.accounts.map((account) => account.currency), ["BOB", "USD"]);
});

test("los extractos en bolivianos no tocan cuentas en dólares", () => {
  assert.deepEqual(importableAccounts(base()).map((account) => account.id), ["bisa"]);
  assert.deepEqual(transferOptions(base(), "bisa", "gasto"), []);
});

test("el cambio de referencia es el del banco del medio y recuerda el de hace 7 días", () => {
  const rates = parseDollarRates(["timestamp,bank,buy,sell,official", "2026-12-20T19:00:00-04:00,A,10,12,", "2026-12-21T07:00:00-04:00,A,10.5,12,", "2026-12-21T19:00:00-04:00,A,10.6,12,",
    "2026-12-28T07:00:00-04:00,A,10.5,11.9,", "2026-12-28T07:00:00-04:00,B,11,12,", "2026-12-28T07:00:00-04:00,C,11.4,11.98,", "2026-12-28T07:00:00-04:00,Parallel,12,12.1,"].join("\n"));
  assert.deepEqual(typicalRates(rates.banks), { buy: 11, sell: 11.98 });
  assert.equal(buyRateDaysAgo(rates, 7), 10.6);
  assert.equal(buyRateDaysAgo(rates, 30), null);
});

test("Supabase guarda dólares, conserva el valor del día y suma presupuestos en bolivianos", async () => {
  const db = await createSandbox();
  const user = randomUUID();
  await addUser(db, user);
  const client = { rpc: async (name, args) => { try { return { data: await rpc(db, user, name, args) }; } catch (error) { return { error }; } } };
  const repository = createSupabaseFinanceRepository(client, user);
  let state = await repository.load();
  const apply = async (action) => { const next = financeReducer(state, action); state = await repository.apply({ action, previousState: state, nextState: next }); };
  await apply(create("bisa", "BOB", 5000));
  await apply(create("usd", "USD", 100));
  await apply({ type: "ADD_BUDGET", payload: { id: "viaje", name: "Viaje", items: [{ id: "hotel", name: "Hotel", planned: 1000 }] } });
  await apply({ type: "ADD_TRANSACTION", payload: { ...move("noche", "gasto", 20, "usd").payload, budgetId: "viaje", budgetItemId: "hotel" }, meta: at(11) });
  await apply({ type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", date: "2026-12-30", destinations: [{ toAccountId: "usd", amount: 240, toAmount: 20 }] }, meta: at(11) });

  const loaded = await repository.load();
  assert.deepEqual([balance(loaded, "bisa"), balance(loaded, "usd")], [4760, 100]);
  assert.equal(loaded.accounts.find((account) => account.id === "usd").currency, "USD");
  assert.equal(tx(loaded, "noche").baseAmount, 220);
  assert.equal(loaded.transactions.find((item) => item.accountId === "usd" && item.type === "transferencia").baseAmount, 240);
  assert.equal(loaded.transactions.filter((item) => item.accountId === "bisa").some((item) => item.baseAmount), false);
  const { rows } = await db.query("select t.currency as tx, e.currency as entry from public.transactions t join public.transaction_entries e on e.transaction_id = t.id and e.user_id = t.user_id where t.account_id = 'usd'");
  assert.ok(rows.length === 3 && rows.every((row) => row.tx === "USD" && row.entry === "USD"));

  const token = await rpc(db, user, "share_budget", { p_budget_id: "viaje" });
  const shared = await rpc(db, user, "get_shared_budget", { p_token: token });
  assert.deepEqual([Number(shared.spent), Number(shared.items[0].spent)], [220, 220]);
  await assert.rejects(rpc(db, user, "get_finance_state_plans"));

  // Repetir la migración no rompe nada ni cambia las cuentas nuevas.
  const { readFile } = await import("node:fs/promises");
  await db.exec(await readFile(new URL("../supabase/migrations/202612280001_dollar_accounts.sql", import.meta.url), "utf8"));
  assert.equal(balance(await repository.load(), "usd"), 100);
  const { rows: [{ definition }] } = await db.query("select pg_get_functiondef('public.claim_due_push_reminders(timestamptz)'::regprocedure) as definition");
  assert.equal(definition.match(/base_amount_minor/g).length, 1);
});
