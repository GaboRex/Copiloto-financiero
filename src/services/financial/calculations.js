// Reglas financieras puras y deterministas. Los movimientos con origen
// balance_adjustment o internal_transfer explican el libro, pero no son ingresos ni gastos.
// El saldo inicial (initial_balance) suma como ingreso en los totales del periodo, pero no
// es actividad habitual: comparaciones, salud y proyecciones lo dejan fuera.
import { addDays, addMonths, clamp, daysBetweenInclusive, endOfMonth, fmtBs, localDateString, nextOccurrence, parseDate, startOfMonth } from "./format.js";
import { getTransactionBalanceDelta, isAssetAccount, isIncomeOrExpense, isOpeningBalance, isOperatingTransaction, isRealUserTransaction, isSavingsAccount, isSpendingAccount } from "./ledger.js";
import { paysRecurring } from "./recurring.js";
import { getSavingsPlans } from "./goals.js";

function amount(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function dateOnly(value) {
  const date = parseDate(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function inPeriod(value, start, end) {
  const date = dateOnly(value);
  return date >= dateOnly(start) && date <= dateOnly(end);
}

function monthKey(value) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function getOperationalTransactions(state, start, end) {
  return (state.transactions || []).filter((transaction) => isOperatingTransaction(transaction) && inPeriod(transaction.date, start, end));
}

// Movimientos que suman en los totales de ingresos y gastos, con los saldos iniciales.
export function getIncomeAndExpenses(state, start, end) {
  return (state.transactions || []).filter((transaction) => isIncomeOrExpense(transaction) && inPeriod(transaction.date, start, end));
}

// `habitual: true` deja fuera los saldos iniciales: sirve para medir hábitos, no totales.
export function summarizePeriod(state, start, end, { habitual = false } = {}) {
  const transactions = habitual ? getOperationalTransactions(state, start, end) : getIncomeAndExpenses(state, start, end);
  const incomes = transactions.filter((transaction) => transaction.type === "ingreso");
  const expenses = transactions.filter((transaction) => transaction.type === "gasto");
  const ingresos = amount(incomes.reduce((sum, transaction) => sum + amount(transaction.amount), 0));
  const gastos = amount(expenses.reduce((sum, transaction) => sum + amount(transaction.amount), 0));
  return {
    start: localDateString(start),
    end: localDateString(end),
    ingresos,
    saldoInicial: amount(incomes.filter(isOpeningBalance).reduce((sum, transaction) => sum + amount(transaction.amount), 0)),
    gastos,
    balanceNeto: amount(ingresos - gastos),
    transactionCount: transactions.length,
    incomeCount: incomes.length,
    expenseCount: expenses.length,
    hasIncomeData: incomes.length > 0,
    hasExpenseData: expenses.length > 0,
  };
}

export function getMonthTransactions(state, ref = new Date(), which = "current", { operationalOnly = false } = {}) {
  const month = which === "current" ? startOfMonth(ref) : addMonths(startOfMonth(ref), -1);
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  return (state.transactions || []).filter((transaction) => inPeriod(transaction.date, start, end) && (!operationalOnly || isOperatingTransaction(transaction)));
}

export function summarizeMonth(state, which = "current", referenceDate = new Date()) {
  const month = which === "current" ? referenceDate : addMonths(referenceDate, -1);
  return summarizePeriod(state, startOfMonth(month), endOfMonth(month));
}

export function getMonthlyComparison(state, referenceDate = new Date()) {
  const today = dateOnly(referenceDate);
  const currentStart = startOfMonth(today);
  const previousStart = addMonths(currentStart, -1);
  const partial = today.getDate() < endOfMonth(today).getDate();
  const previousEnd = partial
    ? new Date(previousStart.getFullYear(), previousStart.getMonth(), Math.min(today.getDate(), endOfMonth(previousStart).getDate()))
    : endOfMonth(previousStart);
  const current = summarizePeriod(state, currentStart, today, { habitual: true });
  const previous = summarizePeriod(state, previousStart, previousEnd, { habitual: true });
  const comparable = current.hasIncomeData && current.hasExpenseData && previous.hasIncomeData && previous.hasExpenseData;
  const minSamples = Math.min(current.transactionCount, previous.transactionCount);
  return {
    available: comparable,
    type: partial ? "month_to_date" : "full_month",
    partial,
    current,
    previous,
    confidence: !comparable ? "insuficiente" : minSamples < 4 ? "baja" : "media",
    label: partial ? "Mes a la fecha vs. mismo día del mes anterior" : "Mes cerrado vs. mes anterior completo",
  };
}

export function summarizeByCategory(state, which = "current", referenceDate = new Date()) {
  const transactions = getMonthTransactions(state, referenceDate, which, { operationalOnly: true }).filter((transaction) => transaction.type === "gasto");
  const byCategory = {};
  transactions.forEach((transaction) => { byCategory[transaction.category] = amount((byCategory[transaction.category] || 0) + amount(transaction.amount)); });
  return Object.entries(byCategory).map(([categoryId, categoryAmount]) => {
    const category = (state.categories || []).find((item) => item.id === categoryId);
    return { categoryId, name: category?.name || categoryId, color: category?.color || "#8A8A8A", amount: categoryAmount };
  }).sort((a, b) => b.amount - a.amount);
}

function categorySummary(state, start, end) {
  const result = {};
  getOperationalTransactions(state, start, end).filter((transaction) => transaction.type === "gasto").forEach((transaction) => {
    result[transaction.category] = amount((result[transaction.category] || 0) + amount(transaction.amount));
  });
  return result;
}

export function getCategoryTrends(state, referenceDate = new Date()) {
  const comparison = getMonthlyComparison(state, referenceDate);
  if (!comparison.available || comparison.confidence === "insuficiente") return [];
  const current = categorySummary(state, comparison.current.start, comparison.current.end);
  const previous = categorySummary(state, comparison.previous.start, comparison.previous.end);
  return [...new Set([...Object.keys(current), ...Object.keys(previous)])].map((categoryId) => {
    const currentAmount = current[categoryId] || 0;
    const previousAmount = previous[categoryId] || 0;
    const category = (state.categories || []).find((item) => item.id === categoryId);
    return {
      categoryId,
      name: category?.name || categoryId,
      current: currentAmount,
      previous: previousAmount,
      change: previousAmount > 0 ? (currentAmount - previousAmount) / previousAmount : null,
      confidence: comparison.confidence,
    };
  }).filter((item) => item.current > 0 || item.previous > 0).sort((a, b) => b.current - a.current);
}

export function getSavingsRealized(state, start = startOfMonth(new Date()), end = new Date()) {
  return amount((state.savingsContributions || []).filter((item) => inPeriod(item.date, start, end)).reduce((sum, item) => sum + amount(item.amount), 0));
}

export function getTotalBalance(state) {
  return amount((state.accounts || []).filter(isAssetAccount).reduce((sum, account) => sum + amount(account.balance), 0));
}

// Dinero de uso diario: todo menos lo apartado en Ahorros.
export function getSpendableBalance(state) {
  return amount((state.accounts || []).filter(isSpendingAccount).reduce((sum, account) => sum + amount(account.balance), 0));
}

export function getSavingsBalance(state) {
  return amount((state.accounts || []).filter(isSavingsAccount).reduce((sum, account) => sum + amount(account.balance), 0));
}

// Balance del periodo partiendo del saldo con el que se llegó a él, para que no salga
// negativo solo porque los ingresos entran a fin de mes:
//   saldo anterior + ingresos − gastos − lo apartado en Ahorros
// Mira las cuentas de uso diario menos lo usado en tarjetas, así que el balance con que
// cierra un mes es el saldo anterior del siguiente. Los saldos iniciales
// del periodo ya van en los ingresos; los ajustes se suman al saldo anterior.
export function getBalanceWithCarryover(state, start, end) {
  const accounts = (state.accounts || []).filter((account) => !isSavingsAccount(account));
  const ids = new Set(accounts.map((account) => account.id));
  const from = dateOnly(start);
  const { ingresos, gastos } = summarizePeriod(state, start, end);
  let saldoAnterior = accounts.reduce((sum, account) => sum + amount(account.balance), 0);
  let aAhorros = 0;
  (state.transactions || []).forEach((transaction) => {
    if (!ids.has(transaction.accountId) || dateOnly(transaction.date) < from) return;
    const delta = getTransactionBalanceDelta(transaction);
    const inside = inPeriod(transaction.date, start, end);
    if (inside && transaction.type === "transferencia") aAhorros -= delta;
    const alreadyOwned = inside && transaction.type !== "transferencia" && !isIncomeOrExpense(transaction);
    if (!alreadyOwned) saldoAnterior -= delta;
  });
  saldoAnterior = amount(saldoAnterior);
  aAhorros = amount(aAhorros);
  return { saldoAnterior, ingresos, gastos, aAhorros, balance: amount(saldoAnterior + ingresos - gastos - aAhorros) };
}

export function getCreditCardDebt(state) {
  return amount((state.accounts || []).filter((account) => account.type === "tarjeta_credito").reduce((sum, account) => sum + Math.abs(Math.min(0, amount(account.balance))), 0));
}

function linkedCardIds(state) {
  return new Set((state.accounts || []).filter((account) => account.type === "tarjeta_credito").map((account) => account.id));
}

export function getManualDebts(state) {
  const cardIds = linkedCardIds(state);
  const cardNames = new Set((state.accounts || []).filter((account) => account.type === "tarjeta_credito").map((account) => String(account.name || "").trim().toLocaleLowerCase("es")));
  return (state.debts || []).filter((debt) => {
    if (debt.linkedAccountId && cardIds.has(debt.linkedAccountId)) return false;
    return !cardNames.has(String(debt.name || "").trim().toLocaleLowerCase("es"));
  });
}

export function getTotalDebtInstallments(state) {
  const manual = getManualDebts(state).filter((debt) => amount(debt.balance) > 0).reduce((sum, debt) => sum + amount(debt.installment), 0);
  const cards = (state.accounts || []).filter((account) => account.type === "tarjeta_credito" && amount(account.balance) < 0).reduce((sum, account) => sum + amount(account.minimumPayment), 0);
  return amount(manual + cards);
}

export function getTotalDebtBalance(state) {
  return amount(getManualDebts(state).reduce((sum, debt) => sum + Math.max(0, amount(debt.balance)), 0) + getCreditCardDebt(state));
}

function addMonthlyOccurrences(items, record, kind, start, end) {
  if (record.active === false || amount(record.amount ?? record.installment ?? record.minimumPayment) <= 0) return;
  const day = record.dayOfMonth ?? record.paymentDay;
  let occurrence = record.nextDate ? dateOnly(record.nextDate) : day ? nextOccurrence(day, start) : null;
  if (!occurrence || Number.isNaN(occurrence.getTime())) return;
  const frequency = record.frequency || "mensual";
  const advance = (date) => frequency === "semanal" ? addDays(date, 7) : frequency === "quincenal" ? addDays(date, 14) : addMonths(date, 1);
  while (occurrence < dateOnly(start)) occurrence = advance(occurrence);
  let guard = 0;
  while (occurrence <= dateOnly(end) && guard < 120) {
    const alreadyRecorded = (record.kind === "ingreso" || kind === "ingreso") && (record.stateTransactions || []).some((transaction) => {
      if (transaction.recurringId !== record.id || transaction.type !== "ingreso") return false;
      return frequency === "mensual" ? monthKey(transaction.date) === monthKey(occurrence) : localDateString(transaction.date) === localDateString(occurrence);
    });
    // Un gasto fijo ya pagado este mes (aunque se anotara a mano) no vuelve a restar.
    const alreadyPaid = kind === "gasto_recurrente" && frequency === "mensual" && (record.stateTransactions || []).some((transaction) =>
      transaction.type === "gasto" && monthKey(transaction.date) === monthKey(occurrence) && paysRecurring(transaction, record));
    if (!alreadyRecorded && !alreadyPaid) {
      const occurrenceAmount = amount(record.amount ?? record.installment ?? record.minimumPayment);
      items.push({ id: `${record.id}-${localDateString(occurrence)}`, sourceId: record.id, name: record.name, amount: occurrenceAmount, date: occurrence, kind, delta: kind === "ingreso" ? occurrenceAmount : -occurrenceAmount });
    }
    occurrence = advance(occurrence);
    guard += 1;
  }
}

export function getUpcomingCommitments(state, days = 30, referenceDate = new Date(), explicitEnd = null) {
  const start = dateOnly(referenceDate);
  const duration = Math.max(1, Number(days) || 30);
  const end = explicitEnd ? dateOnly(explicitEnd) : addDays(start, duration - 1);
  const items = [];
  const transactions = state.transactions || [];
  (state.recurringExpenses || []).forEach((item) => addMonthlyOccurrences(items, { ...item, stateTransactions: transactions }, "gasto_recurrente", start, end));
  getManualDebts(state).filter((debt) => amount(debt.balance) > 0).forEach((debt) => addMonthlyOccurrences(items, debt, "deuda", start, end));
  (state.accounts || []).filter((account) => account.type === "tarjeta_credito" && amount(account.balance) < 0).forEach((account) => addMonthlyOccurrences(items, { ...account, id: account.id, name: `Pago mínimo — ${account.name}`, amount: account.minimumPayment }, "tarjeta", start, end));
  getSavingsPlans(state).filter((plan) => amount(plan.monthlyContribution) > 0 && plan.current < amount(plan.target)).forEach((plan) => {
    const contributions = [];
    addMonthlyOccurrences(contributions, { ...plan, dayOfMonth: plan.contributionDay || 28, amount: plan.monthlyContribution, name: `Aporte — ${plan.name}` }, "objetivo", start, end);
    // Lo que ya se traspasó este mes a la cuenta del plan no se vuelve a comprometer.
    const moved = plan.account ? amount(transactions.filter((item) => item.type === "transferencia" && item.accountId === plan.account.id && monthKey(item.date) === monthKey(start)).reduce((sum, item) => sum + getTransactionBalanceDelta(item), 0)) : 0;
    contributions.forEach((item) => {
      const pending = monthKey(item.date) === monthKey(start) ? amount(item.amount - Math.max(0, moved)) : item.amount;
      if (pending > 0) items.push({ ...item, amount: pending, delta: -pending });
    });
  });
  return items.sort((a, b) => a.date - b.date);
}

// Ingresos por cobrar entre dos fechas: los recurrentes o, si no hay, el ingreso mensual
// estimado al configurar la proyección.
export function getExpectedIncomes(state, start, end) {
  const items = [];
  const stateTransactions = state.transactions || [];
  const incomes = (state.recurringIncomes || []).filter((item) => item.active !== false && amount(item.amount) > 0);
  const settings = state.financialSettings?.projection || {};
  if (incomes.length) {
    incomes.forEach((income) => addMonthlyOccurrences(items, { ...income, kind: "ingreso", stateTransactions }, "ingreso", start, end));
  } else if (amount(settings.expectedMonthlyIncome) > 0) {
    addMonthlyOccurrences(items, {
      id: "expected-income",
      name: "Ingreso esperado",
      amount: settings.expectedMonthlyIncome,
      nextDate: settings.nextIncomeDate,
      dayOfMonth: settings.nextIncomeDate ? null : endOfMonth(start).getDate(),
      frequency: settings.incomeFrequency || "mensual",
      kind: "ingreso",
      stateTransactions,
    }, "ingreso", start, end);
    // Es una estimación del mes completo: lo que ya se cobró este mes no se vuelve a sumar.
    if ((settings.incomeFrequency || "mensual") === "mensual") {
      const collected = amount(getOperationalTransactions(state, startOfMonth(start), endOfMonth(start)).filter((item) => item.type === "ingreso").reduce((sum, item) => sum + amount(item.amount), 0));
      return items.map((item) => {
        if (monthKey(item.date) !== monthKey(start)) return item;
        const pending = amount(item.amount - collected);
        return { ...item, amount: pending, delta: pending };
      }).filter((item) => item.amount > 0).sort((a, b) => a.date - b.date);
    }
  }
  return items.sort((a, b) => a.date - b.date);
}

export function calculateAvailableMoney(state, referenceDate = new Date()) {
  const totalBalance = getSpendableBalance(state);
  const commitments = getUpcomingCommitments(state, 30, referenceDate);
  const committed = amount(commitments.reduce((sum, item) => sum + item.amount, 0));
  return { totalBalance, committed, available: amount(totalBalance - committed), commitments };
}

// Dinero ahorrado como respaldo: el de las cuentas de Ahorros (`apart`, no está en el
// disponible) y lo anotado a mano en planes sin cuenta o en el antiguo fondo (`noted`).
export function getReserve(state) {
  const apart = Math.max(0, getSavingsBalance(state));
  const noted = amount(getSavingsPlans(state).filter((plan) => !plan.account).reduce((sum, plan) => sum + plan.current, 0) + Math.max(0, amount(state.emergencyFund?.current)));
  return { apart, noted, total: amount(apart + noted) };
}

export function getReserveStatus(state, referenceDate = new Date()) {
  const configuredIds = state.financialSettings?.essentialCategoryIds || [];
  const essentialIds = configuredIds.length ? configuredIds : (state.categories || []).filter((category) => category.essential).map((category) => category.id);
  const essentialMonthly = amount(getOperationalTransactions(state, startOfMonth(referenceDate), endOfMonth(referenceDate))
    .filter((transaction) => transaction.type === "gasto" && essentialIds.includes(transaction.category))
    .reduce((sum, transaction) => sum + amount(transaction.amount), 0));
  const monthsTarget = Math.max(1, Number(state.emergencyFund?.monthsTarget) || 3);
  return { essentialMonthly, target: amount(essentialMonthly * monthsTarget), current: getReserve(state).total, monthsTarget };
}

function projectionRange(mode, referenceDate, days) {
  const start = dateOnly(referenceDate);
  if (mode === "month_end") return { start, end: endOfMonth(start), mode };
  return { start, end: addDays(start, Math.max(1, Number(days) || 30) - 1), mode: mode || "rolling_30" };
}

export function projectCashFlow(state, { mode = "rolling_30", days = 30, referenceDate = new Date() } = {}) {
  const range = projectionRange(mode, referenceDate, days);
  const totalBalance = getSpendableBalance(state);
  const settings = state.financialSettings?.projection || {};
  const events = getUpcomingCommitments(state, 30, range.start, range.end).map((item) => ({ ...item, delta: -item.amount }));
  const missing = [];
  const confidenceIssues = [];
  if (!(state.accounts || []).some(isSpendingAccount)) missing.push("una cuenta de activo");

  const incomes = (state.recurringIncomes || []).filter((item) => item.active !== false && amount(item.amount) > 0);
  if (incomes.length) {
    incomes.filter((income) => !income.nextDate && !income.dayOfMonth).forEach((income) => confidenceIssues.push(`fecha de cobro de ${income.name}`));
  } else if (amount(settings.expectedMonthlyIncome) > 0) {
    if (!settings.nextIncomeDate) confidenceIssues.push("próxima fecha de cobro");
  } else {
    missing.push("un ingreso recurrente o esperado");
  }
  events.push(...getExpectedIncomes(state, range.start, range.end));

  const rawVariable = settings.expectedVariableExpenses;
  const hasVariable = rawVariable !== null && rawVariable !== undefined && rawVariable !== "" && Number.isFinite(Number(rawVariable));
  if (!hasVariable) missing.push("gastos variables esperados");
  const variableExpenses = hasVariable ? amount(Number(rawVariable) * (daysBetweenInclusive(range.start, range.end) / 30)) : 0;
  if (variableExpenses > 0) events.push({ id: `variable-${range.mode}`, name: "Gastos variables estimados", amount: variableExpenses, date: range.end, kind: "gasto_variable", delta: -variableExpenses });

  const incompleteCards = (state.accounts || []).filter((account) => account.type === "tarjeta_credito" && amount(account.balance) < 0 && (!(amount(account.minimumPayment) > 0) || !account.paymentDay));
  incompleteCards.forEach((account) => confidenceIssues.push(`pago mínimo o fecha de ${account.name}`));
  getManualDebts(state).filter((debt) => amount(debt.balance) > 0 && (!(amount(debt.installment) > 0) || !debt.paymentDay)).forEach((debt) => confidenceIssues.push(`cuota o fecha de ${debt.name}`));
  [...(state.recurringExpenses || []), ...incomes].filter((item) => item.active !== false && (!item.frequency || (!item.nextDate && !item.dayOfMonth))).forEach((item) => confidenceIssues.push(`recurrencia o fecha de ${item.name}`));

  if (missing.length) return { available: false, missing, confidence: "insuficiente", confidenceIssues, start: totalBalance, end: null, timeline: [], startDate: localDateString(range.start), endDate: localDateString(range.end), days: daysBetweenInclusive(range.start, range.end), mode: range.mode };

  events.sort((a, b) => a.date - b.date);
  let running = totalBalance;
  const timeline = events.map((event) => { running = amount(running + event.delta); return { ...event, balanceAfter: running }; });
  const expectedIncome = amount(events.filter((event) => event.delta > 0).reduce((sum, event) => sum + event.delta, 0));
  const commitments = amount(events.filter((event) => event.delta < 0 && event.kind !== "gasto_variable").reduce((sum, event) => sum + Math.abs(event.delta), 0));
  const minPoint = timeline.reduce((minimum, event) => Math.min(minimum, event.balanceAfter), totalBalance);
  return {
    available: true,
    missing: [],
    confidence: confidenceIssues.length ? "baja" : "media",
    confidenceIssues: [...new Set(confidenceIssues)],
    start: totalBalance,
    end: running,
    timeline,
    minPoint,
    atRisk: minPoint < 0,
    expectedIncome,
    expectedVariableExpenses: variableExpenses,
    commitments,
    startDate: localDateString(range.start),
    endDate: localDateString(range.end),
    days: daysBetweenInclusive(range.start, range.end),
    mode: range.mode,
    formula: { initialBalance: totalBalance, expectedIncome, recurringAndDebtCommitments: commitments, variableExpenses },
  };
}

export function projectBalance(state, days = 30, referenceDate = new Date()) {
  return projectCashFlow(state, { mode: days === 30 ? "rolling_30" : "custom", days, referenceDate });
}

export function getFinancialHealthInputs(state, referenceDate = new Date()) {
  const period = summarizePeriod(state, startOfMonth(referenceDate), referenceDate, { habitual: true });
  const settings = state.financialSettings || {};
  const essentialIds = settings.essentialCategoryIds || [];
  const essentialExpenses = amount(getOperationalTransactions(state, startOfMonth(referenceDate), referenceDate)
    .filter((transaction) => transaction.type === "gasto" && essentialIds.includes(transaction.category))
    .reduce((sum, transaction) => sum + amount(transaction.amount), 0));
  const debtPayments = getTotalDebtInstallments(state);
  const missing = [];
  if (!period.hasIncomeData) missing.push("un ingreso real del período");
  if (!period.hasExpenseData) missing.push("un gasto real del período");
  if (!settings.essentialExpensesConfigured || !essentialIds.length || !(essentialExpenses > 0)) missing.push("gastos esenciales configurados y registrados");
  if (!(Number(settings.savingsTargetValue) > 0)) missing.push("una meta mensual de ahorro");
  if (!state.emergencyFund?.configured) missing.push("cuántos meses de gastos quieres tener ahorrados");
  if (!(settings.debtStatus === "none" || settings.debtStatus === "has_debt")) missing.push("tu situación de deudas");
  if (settings.debtStatus === "has_debt" && getTotalDebtBalance(state) <= 0) missing.push("los detalles de tus deudas");
  const incompleteCards = (state.accounts || []).filter((account) => account.type === "tarjeta_credito" && amount(account.balance) < 0 && (!(amount(account.minimumPayment) > 0) || !account.paymentDay));
  if (incompleteCards.length) missing.push(`pago mínimo y fecha de ${incompleteCards.map((account) => account.name).join(", ")}`);
  return { period, essentialExpenses, debtPayments, missing };
}

export const FINANCIAL_HEALTH_WEIGHTS = { flujoCaja: 0.35, reserva: 0.25, endeudamiento: 0.25, planificacion: 0.15 };

export function calculateFinancialHealth(state, referenceDate = new Date()) {
  const inputs = getFinancialHealthInputs(state, referenceDate);
  if (inputs.missing.length) return { available: false, score: null, breakdown: null, missing: inputs.missing, confidence: "insuficiente", resumen: "Salud financiera aún no disponible" };
  const { ingresos, gastos } = inputs.period;
  const goalCommitments = amount(getSavingsPlans(state).filter((goal) => goal.current < amount(goal.target)).reduce((sum, goal) => sum + amount(goal.monthlyContribution), 0));
  const margin = amount(ingresos - gastos - inputs.debtPayments - goalCommitments);
  const targetRate = state.financialSettings.savingsTargetType === "percentage" ? Number(state.financialSettings.savingsTargetValue) / 100 : Number(state.financialSettings.savingsTargetValue) / ingresos;
  const actualRate = ingresos > 0 ? margin / ingresos : 0;
  const cashScore = clamp((actualRate / Math.max(0.01, targetRate)) * 100, 0, 100);
  const reserve = getReserve(state).total;
  const reserveTarget = inputs.essentialExpenses * Math.max(1, Number(state.emergencyFund.monthsTarget) || 3);
  const reserveRatio = reserveTarget > 0 ? reserve / reserveTarget : 0;
  const reserveScore = clamp(reserveRatio * 100, 0, 100);
  const dti = ingresos > 0 ? inputs.debtPayments / ingresos : 1;
  const debtScore = state.financialSettings.debtStatus === "none" ? 100 : clamp(100 - dti * 180, 0, 100);
  const planningCriteria = [
    { met: state.financialSettings.essentialExpensesConfigured, label: "gastos esenciales definidos" },
    { met: Number(state.financialSettings.savingsTargetValue) > 0, label: "meta de ahorro definida" },
    { met: state.emergencyFund.configured, label: "ahorro de respaldo definido" },
    { met: state.financialSettings.debtStatus === "none" || getTotalDebtBalance(state) > 0, label: "deudas revisadas" },
  ];
  const planningScore = planningCriteria.filter((criterion) => criterion.met).length * 25;
  const breakdown = {
    flujoCaja: { score: Math.round(cashScore), weight: FINANCIAL_HEALTH_WEIGHTS.flujoCaja, reason: margin < 0 ? `Al mes te faltan ${fmtBs(-margin, state.profile?.currency)} para cubrir gastos, deudas y aportes.` : `Al mes te sobran ${fmtBs(margin, state.profile?.currency)} después de gastos, deudas y aportes.`, action: margin < 0 ? "Reduce gastos o compromisos mensuales." : "Mantén un margen acorde con tu meta de ahorro." },
    reserva: { score: Math.round(reserveScore), weight: FINANCIAL_HEALTH_WEIGHTS.reserva, reason: `Tus ahorros cubren ${(inputs.essentialExpenses > 0 ? reserve / inputs.essentialExpenses : 0).toLocaleString("es-BO", { maximumFractionDigits: 1 })} meses de gastos esenciales.`, action: reserveRatio < 1 ? "Aumenta tus ahorros hasta cubrir los meses que elegiste." : "Mantén estos ahorros separados de tus gastos diarios." },
    endeudamiento: { score: Math.round(debtScore), weight: FINANCIAL_HEALTH_WEIGHTS.endeudamiento, reason: `Los pagos mensuales de deuda equivalen al ${Math.round(dti * 100)}% de tus ingresos.`, action: dti > 0.35 ? "Prioriza la deuda de mayor tasa y evita nuevas cuotas." : "Mantén tus pagos al día." },
    planificacion: { score: Math.round(planningScore), weight: FINANCIAL_HEALTH_WEIGHTS.planificacion, reason: `${planningCriteria.filter((criterion) => criterion.met).length} de 4 elementos básicos están configurados.`, action: planningScore < 100 ? `Completa: ${planningCriteria.filter((criterion) => !criterion.met).map((criterion) => criterion.label).join(", ")}.` : "Revisa tus supuestos cuando cambie tu situación." },
  };
  const score = Math.round(Object.values(breakdown).reduce((sum, item) => sum + item.score * item.weight, 0));
  const comparison = getMonthlyComparison(state, referenceDate);
  const confidence = comparison.available && comparison.confidence !== "baja" ? "alta" : "media";
  const lowest = Object.entries(breakdown).sort((a, b) => a[1].score - b[1].score)[0];
  const labels = { flujoCaja: "lo que te sobra al mes", reserva: "tu ahorro de respaldo", endeudamiento: "el peso de tus deudas", planificacion: "la planificación" };
  return { available: true, score, breakdown, weights: FINANCIAL_HEALTH_WEIGHTS, confidence, missing: [], dti, margin, coverageMonths: reserve / inputs.essentialExpenses, resumen: `Tu principal oportunidad está en ${labels[lowest[0]]}.`, inputs };
}

export function hasFinancialData(state) {
  return (state.accounts || []).length > 0 || (state.transactions || []).length > 0 || (state.debts || []).length > 0 || (state.goals || []).length > 0;
}

export function getDataQuality(state, referenceDate = new Date()) {
  const real = (state.transactions || []).filter(isRealUserTransaction).sort((a, b) => dateOnly(a.date) - dateOnly(b.date));
  const ageDays = real.length ? daysBetweenInclusive(real[0].date, referenceDate) : 0;
  return { realMovementCount: real.length, ageDays, level: real.length < 2 ? "insuficiente" : ageDays < 30 ? "baja" : ageDays < 90 ? "media" : "alta" };
}
