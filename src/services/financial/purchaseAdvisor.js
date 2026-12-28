import { calculateAvailableMoney, getDataQuality, getReserve, getReserveStatus, getTotalDebtBalance, projectCashFlow } from "./calculations.js";
import { isSpendingAccount } from "./ledger.js";
import { getSavingsPlans } from "./goals.js";
import { fmtBs } from "./format.js";

function round(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function evaluatePurchase(state, amount, referenceDate = new Date()) {
  const price = round(amount);
  if (!(price > 0)) return { verdict: "incomplete", label: "Indica un monto válido", explanation: "Escribe un precio mayor a cero.", missing: ["precio de la compra"] };

  const cash = calculateAvailableMoney(state, referenceDate);
  const reserve = getReserveStatus(state, referenceDate);
  const { apart, noted } = getReserve(state);
  const projection = projectCashFlow(state, { mode: "rolling_30", referenceDate });
  const dataQuality = getDataQuality(state, referenceDate);
  const settings = state.financialSettings || {};
  const incompleteCards = (state.accounts || []).filter((account) => account.type === "tarjeta_credito" && Number(account.balance) < 0 && (!(Number(account.minimumPayment) > 0) || !account.paymentDay));
  const missing = [];
  if (!(state.accounts || []).some(isSpendingAccount)) missing.push("una cuenta de activo");
  if (!settings.essentialExpensesConfigured || !(reserve.essentialMonthly > 0)) missing.push("gastos esenciales");
  if (!state.emergencyFund?.configured) missing.push("cuántos meses de gastos quieres tener ahorrados");
  if (!(settings.debtStatus === "none" || settings.debtStatus === "has_debt")) missing.push("situación de deudas");
  if (incompleteCards.length) missing.push(`pago mínimo y fecha de ${incompleteCards.map((account) => account.name).join(", ")}`);
  if (!projection.available) missing.push(...projection.missing);
  if (dataQuality.level === "insuficiente") missing.push("al menos un ingreso y un gasto reales");

  const availableAfter = round(cash.available - price);
  const assetsAfter = round(cash.totalBalance - price);
  // La compra no toca las cuentas de Ahorros; lo anotado a mano está en el dinero de uso diario.
  // Antes y después se miden igual: lo anotado solo respalda hasta donde alcanza el disponible.
  const reserveWith = (available) => round(apart + Math.max(0, Math.min(noted, available)));
  const reserveBefore = reserveWith(cash.available);
  const reserveAfter = reserveWith(availableAfter);
  const reserveTarget = reserve.target;
  const reserveMonthsAfter = reserve.essentialMonthly > 0 ? reserveAfter / reserve.essentialMonthly : null;
  const commitmentsCovered = availableAfter >= 0;
  const projectedAfter = projection.available ? round(projection.end - price) : null;
  const activeGoal = getSavingsPlans(state).find((goal) => Number(goal.current) < Number(goal.target) && Number(goal.monthlyContribution) > 0);
  const goalDelayed = activeGoal && reserveAfter < reserveTarget ? activeGoal.name : null;
  const common = {
    price,
    availableBefore: cash.available,
    availableAfter,
    totalAssetsBefore: cash.totalBalance,
    assetsAfter,
    commitments: cash.committed,
    commitmentsCovered,
    reserveBefore,
    reserveAfter,
    reserveTarget,
    reserveMonthsAfter,
    goalDelayed,
    projectedAfter,
    debtBalance: getTotalDebtBalance(state),
    dataQuality: dataQuality.level,
    assumptions: ["Compromisos de los próximos 30 días", "Aportes mensuales a tus planes de ahorro", "Tus ahorros como respaldo"],
    missing: [...new Set(missing)],
  };

  if (price > cash.available || !commitmentsCovered) return { ...common, verdict: "no", label: "No recomendable", explanation: "La compra supera tu dinero disponible después de compromisos y dejaría pagos próximos sin cobertura." };
  if (projection.available && projectedAfter < 0) return { ...common, verdict: "no", label: "No recomendable", explanation: "Aunque puedes pagar hoy, la proyección de 30 días quedaría en negativo." };
  if (missing.length) return { ...common, verdict: "incomplete", label: "Evaluación incompleta", explanation: "La compra cabe en tu saldo, pero faltan datos para confirmar que sea segura." };

  if (reserveAfter < reserveTarget) {
    const severe = reserveAfter < reserveTarget * 0.5;
    const currency = state.profile?.currency;
    // Si la reserva ya estaba corta, la compra no es la causa: se dice tal cual.
    const alreadyShort = reserveBefore < reserveTarget
      ? `Tu reserva ya está ${fmtBs(reserveTarget - reserveBefore, currency)} por debajo del mínimo${reserveAfter < reserveBefore ? ` y esta compra la bajaría a ${fmtBs(reserveAfter, currency)}` : ". Esta compra no la toca, pero conviene completarla primero"}.`
      : null;
    return {
      ...common,
      verdict: severe ? "no" : "precaucion",
      label: severe ? "No recomendable" : "Conviene esperar",
      explanation: alreadyShort || (severe ? "La compra consumiría más de la mitad de la reserva mínima que necesitas conservar." : "La compra dejaría tu reserva por debajo del mínimo configurado."),
    };
  }

  return { ...common, verdict: "si", label: "Recomendable", explanation: "Después de la compra quedan cubiertos tus compromisos, reserva mínima y aportes prioritarios." };
}
