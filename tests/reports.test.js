import test from "node:test";
import assert from "node:assert/strict";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildEmptyState } from "../src/data/mockData.js";
import { projectCashFlow } from "../src/services/financial/calculations.js";
import { localDateString } from "../src/services/financial/format.js";
import { getCategoryChanges, getCategoryDetail, getExpectedMonth, getIncomeStatement, getInflowsOutflows, getMonthRace, getOutlook, getPeriodRange, getPreviousRange } from "../src/services/financial/reports.js";

const NOW = new Date(2026, 11, 22, 15);
const run = (state, ...actions) => actions.reduce(financeReducer, state);
const move = (id, type, amount, date, category, extra = {}) => ({ type: "ADD_TRANSACTION", payload: { id, type, amount, date, category, accountId: "banco", description: id, ...extra } });
const recurring = (kind, id, amount, dayOfMonth, category) => ({ type: "ADD_RECURRING_ITEM", payload: { kind, id, name: id, amount, dayOfMonth, category, frequency: "mensual", active: true } });
const base = () => run(buildEmptyState(), { type: "CREATE_ACCOUNT", payload: { id: "banco", name: "Banco", type: "ahorro", balance: 1000, createdAt: "2026-10-01T12:00:00Z" } });
const span = (...args) => { const range = getPeriodRange(...args); return [localDateString(range.start), localDateString(range.end)]; };

test("los periodos siguen el calendario y retroceden cruzando el año", () => {
  assert.deepEqual(span("dia", 0, NOW), ["2026-12-22", "2026-12-22"]);
  assert.deepEqual(span("semana", 0, NOW), ["2026-12-21", "2026-12-27"]);
  assert.deepEqual(span("semana", 0, new Date(2026, 11, 27)), ["2026-12-21", "2026-12-27"], "el domingo cierra la semana");
  assert.deepEqual(span("mes", -10, NOW), ["2026-02-01", "2026-02-28"]);
  assert.deepEqual(span("trimestre", -4, NOW), ["2025-10-01", "2025-12-31"]);
  assert.deepEqual(span("semestre", -1, NOW), ["2026-01-01", "2026-06-30"]);
  assert.deepEqual(span("anio", -1, NOW), ["2025-01-01", "2025-12-31"]);
});

test("entradas y salidas agrupa por categoría", () => {
  const state = run(base(), move("sueldo", "ingreso", 4000, "2026-12-01", "salario"), move("a", "gasto", 100, "2026-12-02", "alimentacion"), move("b", "gasto", 50.5, "2026-12-22", "alimentacion"), move("c", "gasto", 30, "2026-11-30", "transporte"));
  const { start, end } = getPeriodRange("mes", 0, NOW);
  const month = getInflowsOutflows(state, start, end);
  assert.deepEqual([month.ingresos, month.gastos, month.resultado], [4000, 150.5, 3849.5]);
  assert.deepEqual(month.gastosPorCategoria.map((item) => [item.categoryId, item.amount]), [["alimentacion", 150.5]]);
  assert.equal(getInflowsOutflows(state, NOW, NOW).gastos, 50.5);
  const october = getPeriodRange("mes", -2, NOW);
  assert.deepEqual(getInflowsOutflows(state, october.start, october.end).ingresosPorCategoria.map((item) => [item.categoryId, item.amount]), [["saldo_inicial", 1000]], "el saldo inicial es un ingreso de su mes");
});

test("el estado de resultados cuadra por mes, día y año", () => {
  const state = run(base(), move("s1", "ingreso", 4000, "2026-11-01", "salario"), move("s2", "ingreso", 4000, "2026-12-01", "salario"), move("a", "gasto", 5000, "2026-12-02", "alimentacion"), move("viejo", "gasto", 70, "2025-12-31", "transporte"));
  const months = getIncomeStatement(state, "mes", 0, NOW);
  assert.equal(months.columns.length, 12);
  assert.deepEqual(months.resultado.values.slice(9), [1000, 4000, -1000]);
  assert.equal(months.resultado.total, 4000);
  assert.deepEqual(months.gastos.rows.map((row) => row.categoryId), ["alimentacion"], "no mezcla otros años");
  const days = getIncomeStatement(state, "dia", 0, NOW);
  assert.equal(days.columns.length, 31);
  assert.equal(days.gastos.values[1], 5000);
  const years = getIncomeStatement(state, "anio", 0, NOW);
  assert.deepEqual(years.columns.map((column) => column.key), ["2022", "2023", "2024", "2025", "2026"]);
  assert.deepEqual(years.gastos.values.slice(3), [70, 5000]);
  assert.equal(getIncomeStatement(buildEmptyState(), "mes", 0, NOW).hasData, false);
});

test("lo esperado resta lo pendiente, también lo vencido, y no repite lo ya registrado", () => {
  const plan = run(base(), recurring("gasto", "alquiler", 300, 5, "vivienda"), recurring("gasto", "internet", 100, 28, "servicios"), recurring("ingreso", "sueldo", 2000, 30, "salario"));
  const month = getExpectedMonth(plan, NOW);
  assert.deepEqual([month.balance, month.pendingIncome, month.pendingPayments, month.free], [1000, 2000, 400, 2600]);
  assert.deepEqual(month.payments.map((item) => [item.name, Boolean(item.overdue)]), [["alquiler", true], ["internet", false]]);
  const paid = getExpectedMonth(run(plan, move("alquiler", "gasto", 300, "2026-12-05", "vivienda"), move("sueldo", "ingreso", 2000, "2026-12-20", "salario")), NOW);
  assert.deepEqual([paid.balance, paid.pendingIncome, paid.pendingPayments, paid.free], [2700, 0, 100, 2600]);
});

test("el saldo inicial se ve como recibido, pero no descuenta del ingreso estimado", () => {
  const state = run(buildEmptyState(), { type: "CREATE_ACCOUNT", payload: { id: "banco", name: "Banco", type: "ahorro", balance: 1000, openingDate: "2026-12-05", createdAt: "2026-12-20T12:00:00Z" } }, { type: "SET_PROJECTION_SETTINGS", payload: { expectedMonthlyIncome: 4000 } });
  const month = getExpectedMonth(state, NOW);
  assert.deepEqual([month.received, month.pendingIncome], [1000, 4000]);
});

test("del ingreso estimado solo falta lo que no se cobró", () => {
  const state = run(base(), { type: "SET_PROJECTION_SETTINGS", payload: { expectedMonthlyIncome: 4000 } }, move("s", "ingreso", 3000, "2026-12-10", "salario"));
  assert.equal(getExpectedMonth(state, NOW).pendingIncome, 1000);
});

test("el periodo en curso se compara con los mismos días del anterior", () => {
  const previous = (...args) => { const range = getPreviousRange(...args); return [localDateString(range.start), localDateString(range.end), range.partial]; };
  assert.deepEqual(previous("mes", 0, NOW), ["2026-11-01", "2026-11-22", true]);
  assert.deepEqual(previous("mes", -1, NOW), ["2026-10-01", "2026-10-31", false], "un mes cerrado se compara completo");
  assert.deepEqual(previous("mes", 0, new Date(2026, 2, 30)), ["2026-02-01", "2026-02-28", false], "febrero no se pasa a marzo");
  assert.deepEqual(previous("dia", 0, NOW), ["2026-12-21", "2026-12-21", false]);
});

test("el detalle de una categoría trae el cambio y los movimientos más grandes", () => {
  const state = run(base(), move("nov", "gasto", 100, "2026-11-10", "alimentacion"), move("nov-tarde", "gasto", 900, "2026-11-28", "alimentacion"), ...[10, 40, 30, 20].map((amount, index) => move(`d${amount}`, "gasto", amount, `2026-12-0${index + 1}`, "alimentacion")));
  const detail = getCategoryDetail(state, "gasto", "alimentacion", "mes", 0, NOW);
  assert.deepEqual([detail.total, detail.previous, detail.difference, detail.count], [100, 100, 0, 4]);
  assert.deepEqual(detail.top.map((item) => item.amount), [40, 30, 20]);
});

test("la carrera del mes acumula hasta hoy y compara el mismo día", () => {
  const state = run(base(), move("n1", "gasto", 100, "2026-11-05", "alimentacion"), move("n2", "gasto", 50, "2026-11-30", "transporte"), move("a", "gasto", 80, "2026-12-02", "alimentacion"), move("b", "gasto", 70, "2026-12-22", "salud"));
  const race = getMonthRace(state, "gasto", NOW);
  assert.deepEqual([race.current, race.previous, race.difference, race.previousTotal], [150, 100, 50, 150]);
  assert.equal(race.points.length, 31);
  assert.deepEqual([race.points[20].actual, race.points[21].actual, race.points[22].actual], [80, 150, null]);
  assert.deepEqual([race.points[29].anterior, race.points[30].anterior], [150, null], "noviembre termina el 30");
  assert.equal(getMonthRace(state, "gasto", new Date(2026, 11, 31)).previous, 150, "a fin de mes se compara con el mes completo");
  assert.deepEqual(getCategoryChanges(state, NOW).map((item) => [item.categoryId, item.difference]), [["salud", 70], ["alimentacion", -20]]);
  assert.equal(getMonthRace(base(), "ingreso", new Date(2026, 9, 5)).hasCurrent, false, "el saldo inicial no es un ingreso habitual");
});

test("lo que viene termina en el mismo saldo que la proyección", () => {
  const plan = run(base(), recurring("gasto", "internet", 100, 28, "servicios"), recurring("ingreso", "sueldo", 2000, 30, "salario"));
  const partial = getOutlook(plan, "mes", NOW);
  assert.deepEqual([partial.end, partial.missing.length], [2900, 1], "sin gasto variable muestra lo conocido y avisa");
  const full = run(plan, { type: "SET_PROJECTION_SETTINGS", payload: { expectedVariableExpenses: 900 } });
  for (const [horizon, mode] of [["mes", "month_end"], ["30", "rolling_30"]]) {
    const outlook = getOutlook(full, horizon, NOW);
    const projection = projectCashFlow(full, { mode, referenceDate: NOW });
    assert.equal(outlook.end, projection.end);
    assert.equal(outlook.points.at(-1).balance, projection.end);
    assert.equal(outlook.points.length, projection.days);
  }
  assert.deepEqual(getOutlook(full, "mes", NOW).points.filter((point) => point.events.length).map((point) => point.date), ["2026-12-28", "2026-12-30"]);
  assert.equal(getOutlook(buildEmptyState(), "mes", NOW).available, false);
});

test("el ingreso estimado no se suma otra vez cuando ya se cobró este mes", () => {
  const estimate = run(base(), { type: "SET_PROJECTION_SETTINGS", payload: { expectedMonthlyIncome: 4000, expectedVariableExpenses: 0 } });
  const ends = (state) => [getExpectedMonth(state, NOW).free, projectCashFlow(state, { mode: "month_end", referenceDate: NOW }).end, getOutlook(state, "mes", NOW).end];
  assert.deepEqual(ends(estimate), [5000, 5000, 5000]);
  assert.deepEqual(ends(run(estimate, move("sueldo", "ingreso", 4000, "2026-12-05", "salario"))), [5000, 5000, 5000]);
  assert.deepEqual(ends(run(estimate, move("adelanto", "ingreso", 1000, "2026-12-05", "salario"))), [5000, 5000, 5000]);
});
