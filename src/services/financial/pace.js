// Ritmo del mes: en lugar de un límite diario fijo, compara lo que llevas
// gastado en el día a día con lo que "tocaría" a esta altura del mes.
// Un día de gasto grande no es un problema si el mes en conjunto va bien;
// solo avisamos cuando la tendencia no llega a fin de mes.
import { endOfMonth, startOfMonth } from "./format.js";
import { isOperatingTransaction, isSpendingAccount } from "./ledger.js";
import { getSpendableBalance, getUpcomingCommitments, projectCashFlow } from "./calculations.js";
import { matchesActiveRecurringExpense } from "./recurring.js";

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const MONTHLY_FACTOR = { mensual: 1, quincenal: 2, semanal: 52 / 12 };

// Desde qué día del mes el promedio es fiable para hablar de "tendencia".
export const PACE_TREND_MIN_DAY = 7;
// Margen para decir "vas al día" (fracción del plan del mes).
export const PACE_TOLERANCE = 0.05;

// Tres niveles para leer el estado de un vistazo. Crítico es solo cuando el plan ya se
// pasó o no hay margen; mientras se pueda corregir, es Atención.
export const PACE_LEVEL = {
  con_margen: "perfecto", al_dia: "perfecto",
  adelantado: "atencion", riesgo: "atencion",
  excedido: "critico", sin_margen: "critico",
};

export const PACE_LEVEL_LABEL = { perfecto: "Perfecto", atencion: "Atención", critico: "Crítico" };

function sameMonthDay(value, monthStart, today) {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return date >= monthStart && date <= new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);
}

// Gasto del día a día: gastos reales del mes que no son pagos fijos
// (recurrentes, aunque se hayan registrado a mano) ni parte de un presupuesto
// de viaje/evento.
export function isDayToDayExpense(transaction, recurringExpenses = []) {
  return transaction.type === "gasto" && isOperatingTransaction(transaction) && !transaction.recurringId && !transaction.budgetId
    && !matchesActiveRecurringExpense(transaction, recurringExpenses);
}

function monthlyIncome(state, monthStart, today) {
  const recurring = (state.recurringIncomes || [])
    .filter((income) => income.active !== false && Number(income.amount) > 0)
    .reduce((sum, income) => sum + Number(income.amount) * (MONTHLY_FACTOR[income.frequency || "mensual"] || 1), 0);
  const expected = Number(state.financialSettings?.projection?.expectedMonthlyIncome) || 0;
  const received = (state.transactions || [])
    .filter((transaction) => transaction.type === "ingreso" && isOperatingTransaction(transaction) && sameMonthDay(transaction.date, monthStart, today))
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  return Math.max(recurring || expected, received);
}

// La categoría en la que más se fue el gasto del día a día, para saber por dónde empezar.
function getTopCategory(expenses, categories = []) {
  const totals = new Map();
  expenses.forEach(({ category, amount }) => totals.set(category, (totals.get(category) || 0) + Number(amount || 0)));
  const [id, total] = [...totals].sort((a, b) => b[1] - a[1])[0] || [];
  const name = categories.find((category) => category.id === id)?.name;
  return name && total > 0 ? { id, name, total: round(total) } : null;
}

export function getMonthPace(state, referenceDate = new Date()) {
  if (!(state.accounts || []).some(isSpendingAccount)) return { available: false };
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);
  const daysInMonth = monthEnd.getDate();
  const day = today.getDate();
  const daysLeft = daysInMonth - day + 1; // incluye hoy

  const expenses = (state.transactions || [])
    .filter((transaction) => isDayToDayExpense(transaction, state.recurringExpenses || []) && sameMonthDay(transaction.date, monthStart, today));
  const spent = round(expenses.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0));

  // Lo que de verdad puedes gastar: lo ya gastado + saldo actual + ingresos que aún
  // faltan cobrar este mes − pagos fijos que quedan hasta fin de mes.
  const pendingCommitments = getUpcomingCommitments(state, 31, today, monthEnd).reduce((sum, item) => sum + item.amount, 0);
  const cashFlow = projectCashFlow(state, { mode: "month_end", referenceDate: today });
  const pendingIncome = cashFlow.available ? cashFlow.expectedIncome : 0;
  const capacity = round(spent + Math.max(0, getSpendableBalance(state) + pendingIncome - pendingCommitments));

  // Plan del mes para el día a día, por orden de preferencia.
  const manual = Number(state.financialSettings?.projection?.expectedVariableExpenses);
  const income = monthlyIncome(state, monthStart, today);
  let source;
  let plan;
  if (Number.isFinite(manual) && manual > 0) { source = "manual"; plan = manual; }
  else if (income > 0) {
    const fixed = getUpcomingCommitments(state, 31, monthStart, monthEnd).reduce((sum, item) => sum + item.amount, 0);
    source = "ingresos"; plan = Math.max(0, income - fixed);
  } else { source = "saldo"; plan = capacity; }
  const requested = round(plan);
  const capped = plan > capacity;
  plan = round(Math.min(plan, capacity));

  const expected = round(plan * (day / daysInMonth));
  const remaining = round(plan - spent);
  const perDay = round(Math.max(0, remaining) / daysLeft);
  const idealPerDay = round(plan / daysInMonth);
  const margin = round(expected - spent); // > 0: vas con margen; < 0: vas adelantado
  const tolerance = Math.max(plan * PACE_TOLERANCE, idealPerDay);

  // Tendencia: al ritmo promedio de lo que va del mes, ¿cuánto gastarías en total?
  const projected = round((spent / day) * daysInMonth);
  const trendReliable = day >= PACE_TREND_MIN_DAY;

  let status;
  if (plan <= 0) status = "sin_margen";
  else if (remaining < 0) status = "excedido";
  else if (margin < -tolerance) status = trendReliable && projected > plan * 1.1 ? "riesgo" : "adelantado";
  else if (margin > tolerance) status = "con_margen";
  else status = "al_dia";

  return {
    available: true,
    source, capped, requested, plan, spent, expected, remaining, perDay, idealPerDay, margin, projected,
    day, daysInMonth, daysLeft, trendReliable, status, level: PACE_LEVEL[status],
    excess: round(Math.max(0, spent - plan)),
    topCategory: getTopCategory(expenses, state.categories),
    progress: plan > 0 ? Math.min(1, spent / plan) : 1,
    expectedProgress: day / daysInMonth,
  };
}
