// Traspasos entre cuentas propias: reparto a varias cuentas, atomicidad,
// eliminación, pago de tarjeta y persistencia real en Postgres (PGlite).
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buildEmptyState } from "../src/data/mockData.js";
import { financeReducer } from "../src/context/financeReducer.js";
import { getTotalBalance, getCreditCardDebt, summarizePeriod } from "../src/services/financial/calculations.js";
import { createSandbox, addUser, rpc } from "./helpers/supabaseSandbox.js";

function stateWithAccounts() {
  let state = { ...buildEmptyState(), profile: { ...buildEmptyState().profile, onboardingCompleted: true } };
  state = financeReducer(state, { type: "CREATE_ACCOUNT", payload: { id: "bisa", name: "BISA", type: "ahorro", balance: 5000, createdAt: "2026-11-01T10:00:00Z" } });
  state = financeReducer(state, { type: "CREATE_ACCOUNT", payload: { id: "bnb", name: "BNB", type: "ahorro", balance: 0, createdAt: "2026-11-01T10:00:00Z" } });
  state = financeReducer(state, { type: "CREATE_ACCOUNT", payload: { id: "sol", name: "Banco Sol", type: "ahorro", balance: 0, createdAt: "2026-11-01T10:00:00Z" } });
  return state;
}
const balance = (state, id) => state.accounts.find((account) => account.id === id).balance;

test("repartir el salario desde una cuenta a varias mueve los saldos y conserva el total", () => {
  const before = stateWithAccounts();
  const after = financeReducer(before, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: {
    fromAccountId: "bisa", date: "2026-11-30", description: "Reparto del salario",
    destinations: [{ toAccountId: "bnb", amount: 1500 }, { toAccountId: "sol", amount: 1000 }],
  } });
  assert.equal(balance(after, "bisa"), 2500);
  assert.equal(balance(after, "bnb"), 1500);
  assert.equal(balance(after, "sol"), 1000);
  assert.equal(getTotalBalance(after), getTotalBalance(before));
  const legs = after.transactions.filter((transaction) => transaction.type === "transferencia");
  assert.equal(legs.length, 4, "dos asientos por destino");
  assert.equal(new Set(legs.map((leg) => leg.transferGroupId)).size, 2);
  // Un traspaso no es ingreso ni gasto (el saldo inicial, que sí cuenta, no cambia).
  const period = summarizePeriod(after, new Date(2026, 10, 1), new Date(2026, 10, 30));
  assert.equal(period.ingresos, period.saldoInicial);
  assert.equal(period.gastos, 0);
});

test("el reparto es atómico: si no alcanza el saldo, no se aplica ningún tramo", () => {
  const before = stateWithAccounts();
  const after = financeReducer(before, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: {
    fromAccountId: "bisa", destinations: [{ toAccountId: "bnb", amount: 3000 }, { toAccountId: "sol", amount: 3000 }],
  } });
  assert.equal(after, before);
  assert.equal(financeReducer(before, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", toAccountId: "bisa", amount: 10 } }), before, "origen y destino iguales");
});

test("eliminar un traspaso borra sus dos asientos y revierte ambos saldos", () => {
  const transferred = financeReducer(stateWithAccounts(), { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", toAccountId: "bnb", amount: 800 } });
  const groupId = transferred.transactions.find((transaction) => transaction.type === "transferencia").transferGroupId;
  const reverted = financeReducer(transferred, { type: "DELETE_TRANSFER", payload: groupId });
  assert.equal(balance(reverted, "bisa"), 5000);
  assert.equal(balance(reverted, "bnb"), 0);
  assert.equal(reverted.transactions.some((transaction) => transaction.transferGroupId === groupId), false);
  // Un traspaso no se borra como movimiento suelto (dejaría el otro tramo huérfano).
  const leg = transferred.transactions.find((transaction) => transaction.transferGroupId === groupId);
  assert.equal(financeReducer(transferred, { type: "DELETE_TRANSACTION", payload: leg.id }), transferred);
});

test("pagar la tarjeta desde el banco reduce la deuda sin contarse como gasto", () => {
  let state = stateWithAccounts();
  state = financeReducer(state, { type: "CREATE_ACCOUNT", payload: { id: "card", name: "Visa", type: "tarjeta_credito", balance: 1200, createdAt: "2026-11-01T10:00:00Z" } });
  state = financeReducer(state, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", toAccountId: "card", amount: 500 } });
  assert.equal(balance(state, "bisa"), 4500);
  assert.equal(getCreditCardDebt(state), 700);
  assert.match(state.transactions.find((transaction) => transaction.accountId === "card" && transaction.type === "transferencia").description, /Pago de Visa/);
  // Una tarjeta no puede ser el origen de un traspaso.
  assert.equal(financeReducer(state, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "card", toAccountId: "bnb", amount: 10 } }), state);
});

test("Supabase: el reparto y su eliminación se guardan con el reducer real y los saldos salen del libro", async () => {
  const { createSupabaseFinanceRepository } = await import("../src/repositories/supabaseFinanceRepository.js");
  const { applyWithRebase } = await import("../src/repositories/applyWithRebase.js");
  const db = await createSandbox();
  const user = randomUUID();
  await addUser(db, user);
  const repository = createSupabaseFinanceRepository(pgliteClient(db, user), user);
  async function act(state, action) {
    const nextState = financeReducer(state, action);
    const { saved } = await applyWithRebase({ repository, reducer: financeReducer, action, previousState: state, nextState });
    return saved;
  }

  let state = await repository.load();
  state = await act(state, { type: "CREATE_ACCOUNT", payload: { id: "bisa", name: "BISA", type: "ahorro", balance: 5000 } });
  state = await act(state, { type: "CREATE_ACCOUNT", payload: { id: "bnb", name: "BNB", type: "ahorro", balance: 0 } });
  state = await act(state, { type: "CREATE_ACCOUNT", payload: { id: "sol", name: "Banco Sol", type: "ahorro", balance: 0 } });
  state = await act(state, { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", date: "2026-11-30", destinations: [{ toAccountId: "bnb", amount: 1500 }, { toAccountId: "sol", amount: 1000 }] } });

  let server = (await rpc(db, user, "get_finance_state")).state;
  const serverBalance = (id) => Number(server.accounts.find((account) => account.id === id).balance);
  assert.deepEqual(["bisa", "bnb", "sol"].map(serverBalance), [2500, 1500, 1000]);

  const groupId = state.transactions.find((transaction) => transaction.accountId === "sol" && transaction.type === "transferencia").transferGroupId;
  state = await act(state, { type: "DELETE_TRANSFER", payload: groupId });
  server = (await rpc(db, user, "get_finance_state")).state;
  assert.deepEqual(["bisa", "bnb", "sol"].map(serverBalance), [3500, 1500, 0]);
  assert.equal(server.transactions.filter((transaction) => transaction.type === "transferencia").length, 2);
});

// Cliente mínimo con la forma de supabase-js que usa el repositorio (solo rpc).
function pgliteClient(db, userId) {
  return {
    rpc: async (name, args) => {
      try { return { data: await rpc(db, userId, name, args), error: null }; }
      catch (error) { return { data: null, error: { code: error.code, message: error.message } }; }
    },
  };
}

test("los asientos de un reparto nunca comparten id aunque se creen en el mismo instante", (context) => {
  context.mock.method(Date, "now", () => 1);
  context.mock.method(Math, "random", () => 0.5);
  const after = financeReducer(stateWithAccounts(), { type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: "bisa", date: "2026-11-30", destinations: [{ toAccountId: "bnb", amount: 1500 }, { toAccountId: "sol", amount: 1000 }] } });
  const ids = after.transactions.map((transaction) => transaction.id);
  assert.equal(new Set(ids).size, ids.length);
});
