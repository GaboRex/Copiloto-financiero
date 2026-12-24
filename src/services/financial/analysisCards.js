// Tarjetas de Análisis que cada persona puede mostrar u ocultar. Se guardan solo
// las ocultas (`hiddenAnalysisCards`), así una tarjeta nueva aparece para todos.
export const ANALYSIS_CARDS = [
  { id: "expected_month", name: "Ingresos y gastos esperados", hint: "Cuánto te queda libre este mes" },
  { id: "inflows_outflows", name: "Entradas y salidas", hint: "Gráfico circular por categoría" },
  { id: "income_statement", name: "Estado de resultados personal", hint: "Ingresos, gastos y resultado por periodo" },
  { id: "comparison", name: "Comparación con el mes anterior", hint: "Gráfico de barras" },
  { id: "category_trends", name: "Tendencias por categoría", hint: "Qué subió y qué bajó" },
  { id: "financial_health", name: "Salud financiera", hint: "Tu puntaje y cómo mejorarlo" },
  { id: "month_end_projection", name: "Cómo terminarías el mes", hint: "Proyección al cierre" },
  { id: "rolling_projection", name: "En los próximos 30 días", hint: "Proyección de tu saldo" },
  { id: "insights", name: "Observaciones", hint: "Avisos basados en tus datos" },
];

// Deja solo ids conocidos, sin repetir y siempre en el mismo orden.
export function sanitizeHiddenAnalysisCards(list) {
  if (!Array.isArray(list)) return [];
  const hidden = new Set(list);
  return ANALYSIS_CARDS.filter((card) => hidden.has(card.id)).map((card) => card.id);
}
