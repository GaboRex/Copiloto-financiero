import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildEmptyState } from "../src/data/mockData.js";
import { calculateAvailableMoney, getBalanceWithCarryover, getSavingsBalance, getTotalBalance } from "../src/services/financial/calculations.js";
import { importableAccounts } from "../src/services/import/statementReview.js";
import { createSandbox, addUser, rpc } from "./helpers/supabaseSandbox.js";

const run = (state, ...actions) => actions.reduce(financeReducer, state);
const account = (id, type, balance, createdAt = "2026-11-01T12:00:00Z") => ({ type: "CREATE_ACCOUNT", payload: { id, name: id, type, balance, createdAt } });
const move = (id, type, amount, date, accountId = "bisa") => ({ type: "ADD_TRANSACTION", payload: { id, type, amount, date, accountId, description: id, category: type === "ingreso" ? "salario" : "alimentacion" } });
const transfer = (fromAccountId, toAccountId, amount, date) => ({ type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId, toAccountId, amount, date } });
const balanceOf = (state, id) => state.accounts.find((item) => item.id === id).balance;
const base = () => run(buildEmptyState(), account("bisa", "ahorro", 1000), account("meta", "reserva_ahorro", 500));
const NOV = ["2026-11-01", "2026-11-30"];
const DIC = ["2026-12-01", "2026-12-31"];

test("Ahorros empieza en cero y solo recibe dinero por traspaso", () => {
  const start = base();
  assert.equal(balanceOf(start, "meta"), 0, "no admite saldo inicial");
  const blocked = [
    move("i", "ingreso", 100, "2026-12-01", "meta"),
    move("g", "gasto", 100, "2026-12-01", "meta"),
    { type: "ADJUST_ACCOUNT_BALANCE", payload: { id: "meta", balance: 300 } },
    { type: "IMPORT_STATEMENT", payload: { accountId: "meta", items: [{ id: "imp-1", type: "ingreso", amount: 50, date: "2026-12-01" }] } },
  ];
  blocked.forEach((action) => assert.equal(financeReducer(start, action), start, action.type));
  const withIncome = run(start, move("i", "ingreso", 100, "2026-12-01"));
  assert.equal(financeReducer(withIncome, { type: "UPDATE_TRANSACTION", payload: { id: "i", accountId: "meta" } }), withIncome, "no se reasigna un ingreso a Ahorros");
  const saved = run(start, transfer("bisa", "meta", 300, "2026-12-02"));
  assert.deepEqual([balanceOf(saved, "bisa"), balanceOf(saved, "meta")], [700, 300]);
  const back = run(saved, transfer("meta", "bisa", 100, "2026-12-03"));
  assert.deepEqual([balanceOf(back, "bisa"), balanceOf(back, "meta")], [800, 200]);
});

test("una cuenta no se convierte en Ahorros ni al revés", () => {
  const state = run(base(),
    { type: "UPDATE_ACCOUNT_METADATA", payload: { id: "bisa", type: "reserva_ahorro" } },
    { type: "UPDATE_ACCOUNT_METADATA", payload: { id: "meta", type: "ahorro", name: "Viaje" } });
  assert.deepEqual(state.accounts.map((item) => item.type), ["ahorro", "reserva_ahorro"]);
  assert.equal(state.accounts[1].name, "Viaje");
});

test("lo ahorrado sale del disponible pero sigue en el total", () => {
  const state = run(base(), transfer("bisa", "meta", 300, "2026-12-02"));
  assert.equal(calculateAvailableMoney(state).available, 700);
  assert.equal(getSavingsBalance(state), 300);
  assert.equal(getTotalBalance(state), 1000);
  assert.deepEqual(importableAccounts(state).map((item) => item.id), ["bisa"]);
});

test("el balance arranca con el saldo final del mes anterior", () => {
  const state = run(base(), move("sueldo-nov", "ingreso", 4000, "2026-11-28"), move("g-nov", "gasto", 1500, "2026-11-10"), move("g-dic", "gasto", 900, "2026-12-05"));
  const november = getBalanceWithCarryover(state, ...NOV);
  const december = getBalanceWithCarryover(state, ...DIC);
  assert.deepEqual(november, { saldoAnterior: 0, ingresos: 5000, gastos: 1500, aAhorros: 0, balance: 3500 });
  assert.deepEqual(december, { saldoAnterior: 3500, ingresos: 0, gastos: 900, aAhorros: 0, balance: 2600 });
  assert.equal(december.balance, balanceOf(state, "bisa"));
});

test("el saldo inicial de una cuenta creada este mes cuenta como ingreso y el balance cuadra", () => {
  const state = run(buildEmptyState(), account("bisa", "ahorro", 1000, "2026-12-03T12:00:00Z"), move("g", "gasto", 200, "2026-12-05"));
  assert.deepEqual(getBalanceWithCarryover(state, ...DIC), { saldoAnterior: 0, ingresos: 1000, gastos: 200, aAhorros: 0, balance: 800 });
});

test("ahorrar baja el balance del mes y el cierre coincide con el saldo anterior siguiente", () => {
  const state = run(base(), account("visa", "tarjeta_credito", 0), move("sueldo", "ingreso", 2000, "2026-11-05"), transfer("bisa", "meta", 400, "2026-11-20"),
    move("super", "gasto", 300, "2026-11-21", "visa"), transfer("bisa", "visa", 300, "2026-12-02"), transfer("meta", "bisa", 150, "2026-12-03"));
  const november = getBalanceWithCarryover(state, ...NOV);
  const december = getBalanceWithCarryover(state, ...DIC);
  assert.equal(november.aAhorros, 400);
  assert.equal(november.balance, 2300);
  assert.equal(december.saldoAnterior, november.balance);
  assert.equal(december.aAhorros, -150, "pagar la tarjeta no cuenta como ahorro");
  assert.equal(december.balance, 2450);
});

test("Supabase acepta y devuelve cuentas de Ahorros", async () => {
  const db = await createSandbox();
  const user = randomUUID();
  await addUser(db, user);
  await rpc(db, user, "apply_finance_changes", {
    p_changes: { upsert: { accounts: [{ id: "meta", name: "Meta", type: "reserva_ahorro", currency: "BOB" }] } }, p_expected_revision: 0, p_operation_id: "ahorros",
  });
  const { state } = await rpc(db, user, "get_finance_state");
  assert.equal(state.accounts[0].type, "reserva_ahorro");
});
