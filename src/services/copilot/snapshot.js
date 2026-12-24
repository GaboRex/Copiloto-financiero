// Resumen de tus finanzas para el Copiloto con IA.
//
// Regla de privacidad: solo cifras agregadas y etiquetas genéricas.
// NUNCA se incluyen: tu nombre o email, nombres de cuentas o bancos,
// descripciones o notas de movimientos, ni nombres de deudas o pagos fijos.
// Sí se incluyen nombres de categorías, objetivos y presupuestos (etiquetas
// que tú defines para planificar), recortados a 40 caracteres.
//
// Todos los números salen de las reglas de la app: el modelo solo los explica.
import { calculateAvailableMoney, calculateFinancialHealth, getBalanceWithCarryover, getCategoryTrends, getCreditCardDebt, getManualDebts, getReserveStatus, getSavingsBalance, getUpcomingCommitments, summarizeByCategory, summarizeMonth } from "../financial/calculations.js";
import { getMonthPace } from "../financial/pace.js";
import { goalProgress, estimateGoalCompletion, getSavingsPlans } from "../financial/goals.js";
import { summarizeBudgets } from "../financial/budgets.js";
import { localDateString } from "../financial/format.js";

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const label = (text) => String(text || "").replace(/\s+/g, " ").trim().slice(0, 40);
const COMMITMENT_KIND = { gasto_recurrente: "pago fijo", deuda: "cuota de deuda", tarjeta: "pago mínimo de tarjeta", objetivo: "aporte a plan de ahorro" };
const PACE_STATUS = { con_margen: "vas bien (con margen)", al_dia: "al día", adelantado: "adelantado (gastó más de lo previsto, aún recuperable)", riesgo: "en riesgo (al ritmo actual no llega a fin de mes)", excedido: "excedido (ya usó el plan del mes)", sin_margen: "sin margen tras pagos fijos" };

// balance es el que se ve en Inicio: parte del saldo con el que empezó el mes.
function monthSummary(state, summary) {
  const { saldoAnterior, aAhorros, balance } = getBalanceWithCarryover(state, summary.start, summary.end);
  return { saldoAnterior, ingresos: summary.ingresos, gastos: summary.gastos, pasadoAAhorros: aAhorros, balance, ingresosMenosGastos: summary.balanceNeto, desde: summary.start, hasta: summary.end };
}

export function buildCopilotSnapshot(state, referenceDate = new Date()) {
  const currency = state.profile?.currency || "BOB";
  const cash = calculateAvailableMoney(state, referenceDate);
  const pace = getMonthPace(state, referenceDate);
  const health = calculateFinancialHealth(state, referenceDate);
  const reserve = getReserveStatus(state, referenceDate);
  const today = localDateString(referenceDate);

  return {
    fecha: today,
    moneda: currency === "USD" ? "USD" : "Bs (bolivianos)",
    dinero: {
      saldoEnCuentas: cash.totalBalance,
      ahorrosApartados: getSavingsBalance(state),
      comprometido30Dias: cash.committed,
      disponibleParaGastar: cash.available,
      cantidadDeCuentas: (state.accounts || []).filter((account) => account.type !== "tarjeta_credito").length,
      deudaTarjetas: getCreditCardDebt(state),
    },
    ritmoDelMes: pace.available ? {
      estado: PACE_STATUS[pace.status],
      planDiaADiaDelMes: pace.plan,
      origenDelPlan: pace.source === "manual" ? "definido por la persona" : pace.source === "ingresos" ? "ingresos menos pagos fijos" : "saldo disponible",
      gastadoDiaADia: pace.spent,
      previstoAHoy: pace.expected,
      puedeGastarPorDia: pace.perDay,
      proyeccionGastoDelMes: pace.projected,
      dia: pace.day, diasDelMes: pace.daysInMonth, diasRestantes: pace.daysLeft,
    } : null,
    mesActual: monthSummary(state, summarizeMonth(state, "current", referenceDate)),
    mesAnterior: monthSummary(state, summarizeMonth(state, "previous", referenceDate)),
    gastosPorCategoriaEsteMes: summarizeByCategory(state, "current", referenceDate).slice(0, 10).map((item) => ({ categoria: label(item.name), monto: item.amount })),
    tendenciasPorCategoria: getCategoryTrends(state, referenceDate).slice(0, 8).map((item) => ({
      categoria: label(item.name), esteMes: item.current, mesAnteriorMismoTramo: item.previous,
      cambio: item.change == null ? null : `${Math.round(item.change * 100)}%`,
    })),
    proximosPagos30Dias: getUpcomingCommitments(state, 30, referenceDate).slice(0, 12).map((item) => ({
      tipo: COMMITMENT_KIND[item.kind] || "pago", monto: item.amount, fecha: localDateString(item.date),
    })),
    saludFinanciera: health.available
      ? { puntaje: health.score, deCien: 100, componentes: Object.fromEntries(Object.entries(health.breakdown).map(([key, value]) => [key, { puntaje: value.score, motivo: value.reason, sugerencia: value.action }])) }
      : { disponible: false, falta: health.missing },
    ahorroDeRespaldo: { actual: reserve.current, meta: reserve.target, mesesObjetivo: reserve.monthsTarget, gastoEsencialMensual: reserve.essentialMonthly },
    planesDeAhorro: getSavingsPlans(state).slice(0, 8).map((goal) => {
      const progress = goalProgress(goal);
      const estimate = estimateGoalCompletion(goal);
      return { nombre: label(goal.name), meta: round(goal.target), ahorrado: round(goal.current), falta: round(progress.restante), aporteMensual: round(goal.monthlyContribution), fechaMeta: goal.targetDate || null, mesesEstimados: estimate.months };
    }),
    deudas: getManualDebts(state).filter((debt) => Number(debt.balance) > 0).slice(0, 8).map((debt, index) => ({
      deuda: `Deuda ${index + 1}`, saldo: round(debt.balance), cuotaMensual: round(debt.installment), tasaAnualPct: debt.rate ?? null,
    })),
    presupuestos: summarizeBudgets(state, today).filter((summary) => summary.period === "active" || summary.period === "upcoming").slice(0, 6).map((summary) => ({
      nombre: label(summary.budget.name), estado: summary.period === "active" ? "en curso" : "próximo", planificado: summary.planned, gastado: summary.spent,
      desde: summary.budget.startDate || null, hasta: summary.budget.endDate || null,
    })),
  };
}
