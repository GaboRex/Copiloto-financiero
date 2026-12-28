// Ritmo del mes: un día de gasto grande no debe "castigar" si el mes va bien.
import test from "node:test";
import assert from "node:assert/strict";
import { buildEmptyState } from "../src/data/mockData.js";
import { getMonthPace } from "../src/services/financial/pace.js";

const gasto = (id, date, amount, extra = {}) => ({ id, type: "gasto", amount, accountId: "a", date, category: "comida", origin: "user", ...extra });

function stateWith(transactions, settings = {}) {
  const empty = buildEmptyState();
  return {
    ...empty,
    profile: { ...empty.profile, onboardingCompleted: true },
    accounts: [{ id: "a", name: "BISA", type: "ahorro", balance: 5000 }],
    recurringIncomes: [{ id: "sueldo", name: "Sueldo", amount: 6000, dayOfMonth: 1, frequency: "mensual", active: true }],
    recurringExpenses: [{ id: "alquiler", name: "Alquiler", amount: 1500, dayOfMonth: 5, frequency: "mensual", active: true }],
    financialSettings: { ...empty.financialSettings, projection: { ...empty.financialSettings.projection, ...settings } },
    transactions: [
      { id: "ing", type: "ingreso", amount: 6000, accountId: "a", date: "2026-12-01", category: "salario", origin: "user", recurringId: "sueldo" },
      ...transactions,
    ],
  };
}

const at = (day, hour = 12) => new Date(2026, 11, day, hour);

test("el plan del día a día sale del ingreso menos los pagos fijos del mes", () => {
  const pace = getMonthPace(stateWith([]), at(10));
  assert.equal(pace.source, "ingresos");
  assert.equal(pace.plan, 4500);
  assert.equal(pace.daysInMonth, 31);
  assert.equal(pace.daysLeft, 22);
});

test("un gasto grande al inicio no alarma si el mes en conjunto va bien", () => {
  const state = stateWith([gasto("g1", "2026-12-02", 1200)]);
  // Día 3: va adelantado, pero es pronto para hablar de tendencia.
  assert.equal(getMonthPace(state, at(3)).status, "adelantado");
  // Día 10: lo esperado (≈ Bs 1.452) ya supera lo gastado: vas con margen.
  const later = getMonthPace(state, at(10));
  assert.equal(later.status, "con_margen");
  assert.equal(later.spent, 1200);
  assert.equal(later.perDay, Math.round((3300 / 22) * 100) / 100);
});

test("solo hay riesgo cuando la tendencia del mes no llega", () => {
  const state = stateWith([gasto("g1", "2026-12-02", 1500), gasto("g2", "2026-12-08", 1000)]);
  const pace = getMonthPace(state, at(10));
  assert.equal(pace.status, "riesgo");
  assert.ok(pace.projected > pace.plan);
  assert.equal(getMonthPace(stateWith([gasto("g1", "2026-12-02", 4600)]), at(10)).status, "excedido");
});

test("los pagos fijos, presupuestos de viaje y traspasos no cuentan como día a día", () => {
  const state = stateWith([
    gasto("renta", "2026-12-05", 1500, { recurringId: "alquiler" }),
    gasto("viaje", "2026-12-06", 800, { budgetId: "b-viaje" }),
    { id: "tr", type: "transferencia", amount: 500, accountId: "a", date: "2026-12-07", origin: "internal_transfer", generated: true, balanceDelta: -500 },
    gasto("cafe", "2026-12-07", 30),
  ]);
  assert.equal(getMonthPace(state, at(10)).spent, 30);
});

test("si defines cuánto quieres gastar al mes, se usa ese plan", () => {
  const pace = getMonthPace(stateWith([], { expectedVariableExpenses: 2000 }), at(10));
  assert.equal(pace.source, "manual");
  assert.equal(pace.plan, 2000);
});

test("el plan nunca supera lo que realmente tienes", () => {
  const state = { ...stateWith([gasto("g1", "2026-12-02", 100)]), accounts: [{ id: "a", name: "BISA", type: "ahorro", balance: 900 }] };
  const pace = getMonthPace(state, at(10));
  assert.equal(pace.capped, true);
  assert.equal(pace.plan, 1000);
});

test("un día grande cerca del inicio del mes no marca riesgo; la tendencia sí", () => {
  const lumpy = getMonthPace(stateWith([gasto("g1", "2026-12-02", 1200)]), at(6));
  assert.equal(lumpy.trendReliable, false);
  assert.notEqual(lumpy.status, "riesgo");
  const steady = getMonthPace(stateWith(Array.from({ length: 9 }, (_, index) => gasto(`d${index}`, `2026-12-0${index + 1}`, 220))), at(9));
  assert.equal(steady.status, "riesgo");
});

test("un pago fijo anotado a mano no cuenta como gasto del día a día ni vuelve a restar", () => {
  const state = stateWith([
    gasto("renta", "2026-12-04", 1500, { category: "vivienda", description: "Pago del departamento" }),
    gasto("luz", "2026-12-06", 285, { category: "servicios", description: "Factura" }),
    gasto("almuerzo", "2026-12-06", 40, { category: "comida", description: "Almuerzo" }),
  ]);
  state.recurringExpenses = [
    { id: "alquiler", name: "Alquiler", category: "vivienda", amount: 1500, dayOfMonth: 5, frequency: "mensual", active: true },
    { id: "servicios", name: "Servicios", category: "servicios", amount: 300, dayOfMonth: 20, frequency: "mensual", active: true },
  ];
  const pace = getMonthPace(state, at(10));
  assert.equal(pace.spent, 40);
  assert.notEqual(pace.status, "excedido");
  // La luz ya pagada (dentro del ±10 %) no se cuenta otra vez como pendiente del mes.
  const withoutPayments = getMonthPace({ ...state, transactions: state.transactions.filter((item) => item.id === "ing" || item.id === "almuerzo") }, at(10));
  assert.ok(pace.plan >= withoutPayments.plan - 0.01);
});

test("al pasarse del plan dice por cuánto y en qué se fue más", () => {
  const state = stateWith([gasto("g1", "2026-12-02", 1500, { category: "alimentacion" }), gasto("g2", "2026-12-08", 850, { category: "transporte" })], { expectedVariableExpenses: 2000 });
  const pace = getMonthPace(state, at(10));
  assert.equal(pace.status, "excedido");
  assert.equal(pace.excess, 350);
  assert.deepEqual(pace.topCategory, { id: "alimentacion", name: "Alimentación", total: 1500 });
  assert.equal(getMonthPace(stateWith([]), at(10)).topCategory, null);
});

test("el estado se resume en tres niveles; crítico solo si el plan ya se pasó", () => {
  const level = (amount, day) => getMonthPace(stateWith([gasto("g", `2026-12-0${Math.min(day, 9)}`, amount)]), at(day));
  assert.deepEqual([level(100, 9).status, level(100, 9).level], ["con_margen", "perfecto"]);
  assert.deepEqual([level(3000, 9).status, level(3000, 9).level], ["riesgo", "atencion"]);
  assert.deepEqual([level(3000, 3).status, level(3000, 3).level], ["adelantado", "atencion"]);
  assert.deepEqual([level(4600, 9).status, level(4600, 9).level], ["excedido", "critico"]);
});
