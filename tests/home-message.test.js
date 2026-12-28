// Mensaje del Copiloto en Inicio: una frase y, como máximo, un botón.
import test from "node:test";
import assert from "node:assert/strict";
import { buildEmptyState } from "../src/data/mockData.js";
import { getHomeMessage } from "../src/services/financial/homeMessage.js";
import { getMainInsight } from "../src/services/financial/insights.js";

const tx = (id, type, date, amount, category = type === "gasto" ? "alimentacion" : "salario") => ({ id, type, amount, accountId: "a", date, category, origin: "user" });
const at = (day, hour = 12) => new Date(2026, 11, day, hour);
function stateWith(transactions = [], extra = {}) {
  const empty = buildEmptyState();
  return { ...empty, accounts: [{ id: "a", name: "BISA", type: "ahorro", balance: 5000 }], transactions, ...extra };
}
const income = tx("i", "ingreso", "2026-12-01", 5000);

test("sin primeros movimientos invita a anotar y deja los botones a su tarjeta", () => {
  const message = getHomeMessage(stateWith(), at(10, 21));
  assert.equal(message.key, "inicio");
  assert.equal(message.action, undefined);
});

test("por la noche sin registros ofrece anotar; si ya registró hoy, no insiste", () => {
  const night = at(10, 21);
  assert.equal(getHomeMessage(stateWith([income, tx("g", "gasto", "2026-12-09", 50)]), night).action.type, "register");
  assert.equal(getHomeMessage(stateWith([income, tx("g", "gasto", "2026-12-10", 50)]), night).key, "registrado");
});

test("si lo comprometido supera el saldo, eso va primero", () => {
  const state = stateWith([income, tx("g", "gasto", "2026-12-09", 50)], { recurringExpenses: [{ id: "alq", name: "Alquiler", amount: 9000, dayOfMonth: 20, frequency: "mensual", active: true }] });
  const message = getHomeMessage(state, at(10, 21));
  assert.equal(message.key, "corto");
  assert.equal(message.action.to, "/analisis");
});

test("la observación por categoría dice cuánto gastaste y cuánto cambió", () => {
  const now = new Date();
  const day = (offset) => { const d = new Date(now.getFullYear(), now.getMonth() + offset, 1, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
  const state = stateWith([tx("i0", "ingreso", day(-1), 5000), tx("g0", "gasto", day(-1), 150), tx("i1", "ingreso", day(0), 5000), tx("g1", "gasto", day(0), 570)]);
  const insight = getMainInsight(state);
  assert.match(insight.title, /^Gastaste más en /);
  assert.match(insight.detail, /570,00.*420,00 más que/);
});
