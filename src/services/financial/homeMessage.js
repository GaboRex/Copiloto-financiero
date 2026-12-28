// Mensaje del Copiloto en Inicio: una sola frase según el momento y, si hay algo que
// hacer, un solo botón. Función pura; la pantalla decide cómo ejecutar cada acción.
import { calculateAvailableMoney } from "./calculations.js";
import { fmtBs, localDateString } from "./format.js";
import { getRealMovementProgress, isRealUserTransaction } from "./ledger.js";
import { getMonthPace } from "./pace.js";
import { EVENING_HOUR } from "./reminders.js";

export function getHomeMessage(state, now = new Date()) {
  const money = (value) => fmtBs(value, state.profile?.currency);
  const todayIso = localDateString(now);
  const loggedToday = (state.transactions || []).some((transaction) => String(transaction.date).slice(0, 10) === todayIso
    && (isRealUserTransaction(transaction) || transaction.type === "transferencia"));
  const { available } = calculateAvailableMoney(state, now);
  const pace = getMonthPace(state, now);

  if (available < 0) return { key: "corto", mood: "thinking", text: "Ojo: lo que tienes comprometido supera tu saldo.", action: { type: "link", label: "Ver mis pagos", to: "/analisis" } };
  // Los primeros pasos ya tienen su propia tarjeta con botones.
  if (!getRealMovementProgress(state).complete) return { key: "inicio", mood: "happy", text: "Anota un ingreso y un gasto, y te cuento cómo va tu mes." };
  if (now.getHours() >= EVENING_HOUR && !loggedToday) return { key: "hoy", mood: "thinking", text: "¿Anotaste lo de hoy? Te toma un minuto.", action: { type: "register", label: "Anotar gasto" } };
  // La tarjeta de Ritmo del mes ya trae el detalle y el enlace a los gastos.
  if (pace.status === "excedido") return { key: "excedido", mood: "thinking", text: "Este mes ya pasaste tu plan. Abajo te muestro en qué se fue." };
  if (pace.status === "riesgo") return { key: "riesgo", mood: "thinking", text: `Vas rápido este mes: para llegar bien, gasta unos ${money(pace.perDay)} por día.` };
  if (pace.status === "adelantado") return { key: "adelantado", mood: "idle", text: "Hubo gastos fuertes estos días, pero el mes aún se equilibra. Vamos con calma." };
  if (pace.status === "sin_margen") return { key: "sin_margen", mood: "thinking", text: "Después de tus pagos fijos no queda margen para el día a día este mes." };
  if (loggedToday) return { key: "registrado", mood: "happy", text: "¡Bien! Ya registraste lo de hoy. Vas a buen ritmo este mes." };
  return { key: "ritmo", mood: "happy", text: `Vas a buen ritmo: hoy puedes gastar unos ${money(pace.perDay)} con tranquilidad.` };
}
