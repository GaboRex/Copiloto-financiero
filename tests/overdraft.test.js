import test from "node:test";
import assert from "node:assert/strict";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildEmptyState } from "../src/data/mockData.js";
import { getOverdraft } from "../src/services/financial/ledger.js";

const run = (state, ...actions) => actions.reduce(financeReducer, state);
const base = () => run(buildEmptyState(),
  { type: "CREATE_ACCOUNT", payload: { id: "banco", name: "Banco", type: "ahorro", balance: 96 } },
  { type: "CREATE_ACCOUNT", payload: { id: "visa", name: "Visa", type: "tarjeta_credito", balance: 50 } });
const expense = (amount, accountId = "banco") => ({ id: "g", type: "gasto", amount, accountId, date: "2026-12-22", description: "g", category: "otros" });
const balanceOf = (state, id) => state.accounts.find((item) => item.id === id).balance;

test("un gasto de 100 con saldo 96 avisa y deja la cuenta en -4", () => {
  const state = base();
  assert.equal(getOverdraft(state.accounts, expense(100)).after, -4);
  assert.equal(balanceOf(run(state, { type: "ADD_TRANSACTION", payload: expense(100) }), "banco"), -4);
});

test("no avisa si alcanza, si es ingreso o si es tarjeta", () => {
  const { accounts } = base();
  assert.equal(getOverdraft(accounts, expense(96)), null);
  assert.equal(getOverdraft(accounts, { ...expense(500), type: "ingreso" }), null);
  assert.equal(getOverdraft(accounts, expense(500, "visa")), null);
});

test("al editar solo avisa si el cambio empeora un saldo negativo", () => {
  const state = run(base(), { type: "ADD_TRANSACTION", payload: expense(100) });
  const previous = state.transactions.find((item) => item.id === "g");
  assert.equal(getOverdraft(state.accounts, expense(100), previous), null, "sin cambio de monto");
  assert.equal(getOverdraft(state.accounts, expense(98), previous), null, "mejora el saldo");
  assert.equal(getOverdraft(state.accounts, expense(110), previous).after, -14);
});

test("guardar una cuenta en negativo sin tocar el saldo no crea un ajuste", () => {
  const state = run(base(), { type: "ADD_TRANSACTION", payload: expense(100) });
  assert.equal(financeReducer(state, { type: "ADJUST_ACCOUNT_BALANCE", payload: { id: "banco", balance: -4 } }), state);
  assert.equal(balanceOf(run(state, { type: "ADJUST_ACCOUNT_BALANCE", payload: { id: "visa", balance: -5 } }), "visa") + 0, 0);
});
