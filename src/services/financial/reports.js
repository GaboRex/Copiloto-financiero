// Datos de los reportes de Análisis. Son funciones puras: cada gráfico recibe lo que
// necesita ya calculado, así se pueden reutilizar en otras pantallas.
import { addDays, addMonths, endOfMonth, fmtRango, localDateString, parseDate, startOfMonth } from "./format.js";
import { getExpectedIncomes, getIncomeAndExpenses, getOperationalTransactions, getSpendableBalance, getUpcomingCommitments, summarizePeriod } from "./calculations.js";
import { isSpendingAccount } from "./ledger.js";
import { paysRecurring } from "./recurring.js";

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const sum = (items, pick) => round(items.reduce((total, item) => total + (Number(pick(item)) || 0), 0));
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const monthName = (date, month = "long") => date.toLocaleDateString("es-BO", { month }).replace(".", "");

/* ---- Periodos ---- */

export const PERIODS = [
  { id: "dia", name: "Día" },
  { id: "semana", name: "Semana" },
  { id: "mes", name: "Mes" },
  { id: "trimestre", name: "Trimestre" },
  { id: "semestre", name: "Semestre" },
  { id: "anio", name: "Año" },
];

// Periodo de calendario. offset 0 es el actual, -1 el anterior, etc. La semana va de lunes a domingo.
export function getPeriodRange(period, offset = 0, referenceDate = new Date()) {
  const today = parseDate(localDateString(referenceDate));
  const year = today.getFullYear();
  if (period === "dia") {
    const day = addDays(today, offset);
    return { start: day, end: day, label: capitalize(day.toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long", ...(day.getFullYear() === year ? {} : { year: "numeric" }) })) };
  }
  if (period === "semana") {
    const start = addDays(today, -((today.getDay() + 6) % 7) + offset * 7);
    const end = addDays(start, 6);
    return { start, end, label: fmtRango(start, end) };
  }
  if (period === "anio") {
    const start = new Date(year + offset, 0, 1);
    return { start, end: new Date(year + offset, 11, 31), label: String(start.getFullYear()) };
  }
  const months = { mes: 1, trimestre: 3, semestre: 6 }[period] || 1;
  const start = new Date(year, Math.floor(today.getMonth() / months) * months + offset * months, 1);
  const end = endOfMonth(addMonths(start, months - 1));
  const label = months === 1
    ? `${capitalize(monthName(start))} ${start.getFullYear()}`
    : `${capitalize(monthName(start, "short"))} – ${monthName(end, "short")} ${start.getFullYear()}`;
  return { start, end, label };
}

/* ---- Entradas y salidas ---- */

function byCategory(state, transactions) {
  const totals = new Map();
  transactions.forEach((transaction) => totals.set(transaction.category, round((totals.get(transaction.category) || 0) + (Number(transaction.amount) || 0))));
  return [...totals].map(([categoryId, amount]) => {
    const category = (state.categories || []).find((item) => item.id === categoryId);
    return { categoryId, name: category?.name || categoryId || "Sin categoría", color: category?.color || "#8A8A8A", amount };
  }).sort((a, b) => b.amount - a.amount);
}

export function getInflowsOutflows(state, start, end) {
  const transactions = getIncomeAndExpenses(state, start, end);
  const { ingresos, gastos, balanceNeto } = summarizePeriod(state, start, end);
  return {
    ingresos, gastos, resultado: balanceNeto,
    ingresosPorCategoria: byCategory(state, transactions.filter((item) => item.type === "ingreso")),
    gastosPorCategoria: byCategory(state, transactions.filter((item) => item.type === "gasto")),
  };
}

/* ---- Estado de resultados ---- */

export const YEARS_SHOWN = 5;

function statementColumns(granularity, offset, referenceDate) {
  const today = parseDate(localDateString(referenceDate));
  if (granularity === "dia") {
    const { start, end, label } = getPeriodRange("mes", offset, today);
    return { label, columns: Array.from({ length: end.getDate() }, (_, index) => {
      const day = addDays(start, index);
      return { key: localDateString(day), label: String(day.getDate()), fullLabel: day.toLocaleDateString("es-BO", { day: "numeric", month: "long" }) };
    }) };
  }
  if (granularity === "anio") {
    const last = today.getFullYear();
    return { label: `${last - YEARS_SHOWN + 1} – ${last}`, columns: Array.from({ length: YEARS_SHOWN }, (_, index) => {
      const year = String(last - YEARS_SHOWN + 1 + index);
      return { key: year, label: year, fullLabel: year };
    }) };
  }
  const { start, label } = getPeriodRange("anio", offset, today);
  return { label, columns: Array.from({ length: 12 }, (_, index) => {
    const month = new Date(start.getFullYear(), index, 1);
    return { key: localDateString(month).slice(0, 7), label: capitalize(monthName(month, "short")), fullLabel: `${capitalize(monthName(month))} ${month.getFullYear()}` };
  }) };
}

// Ingresos − gastos por columna de tiempo: los días de un mes, los meses de un año o los
// últimos años. El saldo inicial cuenta como ingreso; los ajustes y traspasos no aparecen.
export function getIncomeStatement(state, granularity = "mes", offset = 0, referenceDate = new Date()) {
  const { label, columns } = statementColumns(granularity, offset, referenceDate);
  const keyLength = columns[0].key.length;
  const position = new Map(columns.map((column, index) => [column.key, index]));
  const rows = new Map();
  const totals = { ingreso: columns.map(() => 0), gasto: columns.map(() => 0) };
  getIncomeAndExpenses(state, new Date(1900, 0, 1), new Date(9999, 0, 1)).forEach((transaction) => {
    const index = position.get(localDateString(transaction.date).slice(0, keyLength));
    if (index === undefined) return;
    const rowKey = `${transaction.type}:${transaction.category}`;
    if (!rows.has(rowKey)) {
      const category = (state.categories || []).find((item) => item.id === transaction.category);
      rows.set(rowKey, { key: rowKey, type: transaction.type, categoryId: transaction.category, name: category?.name || transaction.category || "Sin categoría", values: columns.map(() => 0) });
    }
    const row = rows.get(rowKey);
    row.values[index] = round(row.values[index] + Number(transaction.amount || 0));
    totals[transaction.type][index] = round(totals[transaction.type][index] + Number(transaction.amount || 0));
  });
  const ofType = (type) => [...rows.values()].filter((row) => row.type === type)
    .map((row) => ({ ...row, total: sum(row.values, (value) => value) })).sort((a, b) => b.total - a.total);
  const resultado = columns.map((_, index) => round(totals.ingreso[index] - totals.gasto[index]));
  return {
    label, columns,
    ingresos: { rows: ofType("ingreso"), values: totals.ingreso, total: sum(totals.ingreso, (value) => value) },
    gastos: { rows: ofType("gasto"), values: totals.gasto, total: sum(totals.gasto, (value) => value) },
    resultado: { values: resultado, total: sum(resultado, (value) => value) },
    hasData: rows.size > 0,
  };
}

/* ---- Ingresos y gastos esperados ---- */

// Lo que quedaría libre este mes: saldo de uso diario + lo que falta cobrar − lo que falta
// pagar. Un gasto fijo mensual cuya fecha ya pasó y no tiene un gasto registrado sigue
// pendiente (overdue). Un ingreso atrasado, en cambio, no se da por hecho.
export function getExpectedMonth(state, referenceDate = new Date()) {
  const today = parseDate(localDateString(referenceDate));
  const start = startOfMonth(today);
  const end = endOfMonth(today);
  const transactions = getOperationalTransactions(state, start, end);
  // El saldo inicial no es sueldo cobrado: no descuenta del ingreso estimado.
  const collected = sum(transactions.filter((item) => item.type === "ingreso"), (item) => item.amount);
  const received = summarizePeriod(state, start, end).ingresos;
  const spent = sum(transactions.filter((item) => item.type === "gasto"), (item) => item.amount);

  const monthly = new Set((state.recurringExpenses || []).filter((item) => !item.nextDate && (item.frequency || "mensual") === "mensual").map((item) => item.id));
  const overdue = getUpcomingCommitments(state, 31, start, end)
    .filter((item) => item.kind === "gasto_recurrente" && item.date < today && monthly.has(item.sourceId))
    .map((item) => ({ ...item, overdue: true }));
  const payments = [...overdue, ...getUpcomingCommitments(state, 31, today, end)];

  const recurringIncomes = new Map((state.recurringIncomes || []).map((item) => [item.id, item]));
  const incomes = getExpectedIncomes(state, today, end).flatMap((item) => {
    const source = recurringIncomes.get(item.sourceId);
    // Ingreso estimado en la proyección: solo falta lo que no se haya cobrado ya este mes.
    if (!source) {
      if ((state.financialSettings?.projection?.incomeFrequency || "mensual") !== "mensual") return [item];
      const pending = round(item.amount - collected);
      return pending > 0 ? [{ ...item, amount: pending }] : [];
    }
    const alreadyReceived = (source.frequency || "mensual") === "mensual"
      && transactions.some((transaction) => transaction.type === "ingreso" && paysRecurring(transaction, source));
    return alreadyReceived ? [] : [item];
  });

  const balance = getSpendableBalance(state);
  const pendingIncome = sum(incomes, (item) => item.amount);
  const pendingPayments = sum(payments, (item) => item.amount);
  return {
    available: (state.accounts || []).some(isSpendingAccount),
    end, balance, received, spent, incomes, payments, pendingIncome, pendingPayments,
    free: round(balance + pendingIncome - pendingPayments),
    hasPlan: incomes.length + payments.length > 0,
  };
}
