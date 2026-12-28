// Planes de ahorro: avance desde la cuenta de Ahorros, reglas de asociación y paso del
// antiguo fondo de emergencia a un plan.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildEmptyState, buildDemoState } from "../src/data/mockData.js";
import { getReserve, getUpcomingCommitments } from "../src/services/financial/calculations.js";
import { getLinkableAccounts, getMonthlyNeeded, getSavingsPlans } from "../src/services/financial/goals.js";
import { evaluatePurchase } from "../src/services/financial/purchaseAdvisor.js";
import { createSandbox, addUser, rpc } from "./helpers/supabaseSandbox.js";

const run = (state, ...actions) => actions.reduce(financeReducer, state);
const account = (id, type, balance = 0) => ({ type: "CREATE_ACCOUNT", payload: { id, name: id, type, balance, createdAt: "2026-12-01T12:00:00Z" } });
const transfer = (from, to, amount, date = "2026-12-05") => ({ type: "TRANSFER_BETWEEN_ACCOUNTS", payload: { fromAccountId: from, toAccountId: to, amount, date } });
const plan = (id, extra = {}) => ({ type: "ADD_GOAL", payload: { id, name: id, target: 1000, monthlyContribution: 0, ...extra } });
const base = () => run(buildEmptyState(), account("banco", "ahorro", 5000), account("viaje", "reserva_ahorro"), account("casa", "reserva_ahorro"));
const NOW = new Date(2026, 11, 24);

test("el avance de un plan asociado es el saldo de su cuenta y sube con los traspasos", () => {
  const state = run(base(), plan("p", { linkedAccountId: "viaje", current: 80 }), transfer("banco", "viaje", 300));
  assert.equal(getSavingsPlans(state)[0].current, 300);
  assert.equal(financeReducer(state, { type: "ADD_TO_GOAL", payload: { id: "p", amount: 50 } }), state, "no se anota a mano");
  const unlinked = run(state, { type: "UPDATE_GOAL", payload: { id: "p", linkedAccountId: null } });
  assert.equal(getSavingsPlans(unlinked)[0].current, 80, "al quitar la cuenta vuelve lo anotado");
});

test("cada cuenta de Ahorros sirve a un solo plan y no se aceptan otras cuentas", () => {
  const state = run(base(), plan("a", { linkedAccountId: "viaje" }), plan("b", { linkedAccountId: "viaje" }), plan("c", { linkedAccountId: "banco" }));
  assert.deepEqual(state.goals.map((goal) => goal.linkedAccountId), ["viaje", null, null]);
  assert.deepEqual(getLinkableAccounts(state).map((item) => item.id), ["casa"]);
  assert.deepEqual(getLinkableAccounts(state, "a").map((item) => item.id), ["viaje", "casa"]);
  const simulated = run(state, { type: "UPDATE_GOAL", payload: { id: "a", monthlyContribution: 100 } });
  assert.equal(simulated.goals[0].linkedAccountId, "viaje", "cambiar el aporte conserva la cuenta");
  assert.equal(run(state, { type: "DELETE_ACCOUNT", payload: "viaje" }).goals[0].linkedAccountId, null);
});

test("el fondo de emergencia pasa a plan sin perder ni duplicar lo anotado", () => {
  const before = run(base(), { type: "SET_EMERGENCY_FUND", payload: { current: 700, configured: true } });
  const after = run(before, { type: "CONVERT_EMERGENCY_FUND", payload: { name: "Fondo de emergencia", target: 2000, current: 700, monthlyContribution: 0, linkedAccountId: null } });
  assert.deepEqual([after.goals.length, after.goals[0].current, after.emergencyFund.current], [1, 700, 0]);
  assert.equal(getReserve(before).total, 700);
  assert.equal(getReserve(after).total, 700);
});

test("el aporte mensual descuenta lo ya traspasado este mes", () => {
  const state = run(base(), plan("p", { linkedAccountId: "viaje", monthlyContribution: 200 }));
  const pending = (value) => getUpcomingCommitments(value, 31, new Date(2026, 11, 10), new Date(2026, 11, 31)).map((item) => item.amount);
  assert.deepEqual(pending(state), [200]);
  assert.deepEqual(pending(run(state, transfer("banco", "viaje", 150))), [50]);
  assert.deepEqual(pending(run(state, transfer("banco", "viaje", 200))), []);
});

test("la fecha del plan dice cuánto ahorrar al mes", () => {
  const goal = { target: 1000, current: 100, targetDate: "2027-03-15" };
  assert.deepEqual([getMonthlyNeeded(goal, NOW).months, getMonthlyNeeded(goal, NOW).monthly], [3, 300]);
  assert.equal(getMonthlyNeeded({ ...goal, targetDate: "2026-12-30" }, NOW).monthly, 900);
  assert.equal(getMonthlyNeeded({ ...goal, targetDate: "2026-12-01" }, NOW).overdue, true);
  assert.equal(getMonthlyNeeded({ ...goal, targetDate: null }, NOW), null);
  assert.equal(getMonthlyNeeded({ ...goal, current: 1000 }, NOW), null);
});

test("una compra no toca lo que está en cuentas de Ahorros", () => {
  const state = run(base(), transfer("banco", "viaje", 3000));
  const result = evaluatePurchase(state, 1900, NOW);
  assert.equal(result.availableAfter, 100);
  assert.equal(result.reserveAfter, 3000);
});

test("Supabase guarda la cuenta asociada y la fecha, y respeta a cada usuario", async () => {
  const db = await createSandbox();
  const user = randomUUID();
  const other = randomUUID();
  await addUser(db, user);
  await addUser(db, other);
  const goal = { id: "p", name: "Viaje", target: 1000, current: 0, monthlyContribution: 0, targetDate: "2027-03-15", linkedAccountId: "viaje" };
  const change = (id, revision, upsert, who = user) => rpc(db, who, "apply_finance_changes", { p_changes: { upsert }, p_expected_revision: revision, p_operation_id: id });
  const goals = async (who = user) => (await rpc(db, who, "get_finance_state")).state.goals;
  await change("1", 0, { accounts: [{ id: "viaje", name: "Viaje", type: "reserva_ahorro", currency: "BOB" }], goals: [goal] });
  assert.deepEqual((await goals()).map((item) => [item.linkedAccountId, item.targetDate]), [["viaje", "2027-03-15"]]);
  const { linkedAccountId, ...older } = goal;
  await change("2", 1, { goals: [{ ...older, name: "Playa" }] });
  assert.deepEqual((await goals()).map((item) => [item.name, item.linkedAccountId]), [["Playa", linkedAccountId]], "una app anterior no borra la asociación");
  await change("3", 2, { goals: [{ ...goal, linkedAccountId: null }] });
  assert.equal((await goals())[0].linkedAccountId, null);
  await assert.rejects(change("4", 0, { goals: [goal] }, other), "no se asocia la cuenta de otra persona");
  assert.deepEqual(await goals(other), []);
});

test("la reserva se mide igual antes y después de una compra, y dice si ya estaba corta", () => {
  const demo = buildDemoState();
  const today = new Date();
  const result = evaluatePurchase(demo, 200, today);
  // Lo anotado a mano solo respalda hasta el disponible: la compra baja la reserva en su precio, no en más.
  assert.equal(result.reserveBefore, result.availableBefore);
  assert.equal(result.reserveBefore - result.reserveAfter, 200);
  assert.ok(result.reserveBefore < result.reserveTarget);
  assert.match(result.explanation, /^Tu reserva ya está .* por debajo del mínimo y esta compra la bajaría a/);
});
