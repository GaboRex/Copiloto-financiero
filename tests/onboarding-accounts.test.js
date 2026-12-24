import test from "node:test";
import assert from "node:assert/strict";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildEmptyState } from "../src/data/mockData.js";
import { getBlockingMovements } from "../src/services/financial/ledger.js";

const create = (state, name, balance, requestId) => financeReducer(state, { type: "CREATE_ACCOUNT", payload: { name, type: "ahorro", balance, currency: "BOB", requestId } });

test("una cuenta recién creada se puede corregir y eliminar, y volver a crear", () => {
  let state = create(buildEmptyState(), "Banco A", 100, "r1");
  const { id } = state.accounts[0];
  state = financeReducer(state, { type: "UPDATE_ACCOUNT_METADATA", payload: { id, name: "Banco Bisa" } });
  state = financeReducer(state, { type: "ADJUST_ACCOUNT_BALANCE", payload: { id, balance: 250 } });
  assert.equal(state.accounts[0].name, "Banco Bisa");
  assert.equal(state.accounts[0].balance, 250);
  assert.equal(getBlockingMovements(state.transactions, id).length, 0);
  state = financeReducer(state, { type: "DELETE_ACCOUNT", payload: id });
  assert.equal(state.accounts.length, 0);
  assert.equal(state.transactions.length, 0);
  assert.equal(create(state, "Banco B", 50, "r2").accounts.length, 1);
});

test("los movimientos propios y los traspasos impiden eliminar la cuenta", () => {
  const transactions = [
    { accountId: "a", type: "ajuste", generated: true },
    { accountId: "a", type: "gasto" },
    { accountId: "a", type: "transferencia", generated: true },
    { accountId: "b", type: "gasto" },
  ];
  assert.equal(getBlockingMovements(transactions, "a").length, 2);
});
