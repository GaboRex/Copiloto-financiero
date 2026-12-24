// Planes de ahorro (en el estado, `goals`): avance, fecha estimada y simulador.
import { isSavingsAccount } from "./ledger.js";
import { parseDate } from "./format.js";

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Planes con su avance real. Si el plan tiene una cuenta de Ahorros asociada, lo ahorrado es
// el saldo de esa cuenta y `current` (lo anotado a mano) no cuenta.
export function getSavingsPlans(state) {
  return (state.goals || []).map((goal) => {
    const account = goal.linkedAccountId ? (state.accounts || []).find((item) => item.id === goal.linkedAccountId && isSavingsAccount(item)) : null;
    return { ...goal, account: account || null, current: Math.max(0, round(account ? account.balance : goal.current)) };
  });
}

// Cuentas de Ahorros que puede usar un plan: cada una sirve a un solo plan.
export function getLinkableAccounts(state, goalId = null) {
  const taken = new Set((state.goals || []).filter((goal) => goal.id !== goalId).map((goal) => goal.linkedAccountId).filter(Boolean));
  return (state.accounts || []).filter((account) => isSavingsAccount(account) && !taken.has(account.id));
}

export function goalProgress(goal) {
  const restante = Math.max(0, goal.target - goal.current);
  const progresoPct = goal.target > 0 ? Math.min(1, goal.current / goal.target) : 0;
  return { restante, progresoPct };
}

// Cuánto ahorrar al mes para llegar a la fecha del plan. null si no tiene fecha o ya se cumplió.
export function getMonthlyNeeded(goal, referenceDate = new Date()) {
  const { restante } = goalProgress(goal);
  if (!goal.targetDate || restante === 0) return null;
  const date = parseDate(goal.targetDate);
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  if (date < today) return { overdue: true, date, months: 0, monthly: round(restante) };
  const months = Math.max(1, (date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth());
  return { overdue: false, date, months, monthly: Math.ceil((restante / months) * 100) / 100 };
}

// Dado un aporte mensual, calcula en cuántos meses se alcanza la meta y la
// fecha estimada. Es la función que usa tanto la tarjeta del plan como
// el simulador ("¿qué pasa si ahorro Bs X al mes?").
export function estimateGoalCompletion(goal, monthlyContribution = goal.monthlyContribution) {
  const { restante } = goalProgress(goal);
  if (restante === 0) {
    return { months: 0, date: new Date() };
  }
  const contribution = Number(monthlyContribution);
  if (!Number.isFinite(contribution) || contribution <= 0) {
    return { months: null, date: null };
  }
  const months = Math.ceil(restante / contribution);
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return { months, date };
}
