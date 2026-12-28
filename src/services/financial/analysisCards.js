// Tarjetas de Análisis que cada persona puede mostrar u ocultar. Se guardan solo
// las ocultas (`hiddenAnalysisCards`), así una tarjeta nueva aparece para todos.
export const ANALYSIS_CARDS = [
  { id: "inflows_outflows", name: "Tu dinero por categoría", hint: "Gráfico circular de gastos e ingresos" },
  { id: "month_comparison", name: "Frente al mes pasado", hint: "Si gastas más o menos, y en qué" },
  { id: "outlook", name: "Lo que viene", hint: "Cómo se moverá tu saldo" },
  { id: "income_statement", name: "Ingresos y gastos en el tiempo", hint: "Barras y estado de resultados completo" },
  { id: "financial_health", name: "Salud financiera", hint: "Tu puntaje y cómo mejorarlo" },
  { id: "insights", name: "Observaciones", hint: "Avisos basados en tus datos" },
];

// Tarjetas anteriores que hoy son una sola. La nueva empieza oculta solo si la persona
// había ocultado todas las que reúne; si dejó alguna a la vista, se muestra.
const MERGED_CARDS = {
  month_comparison: ["comparison", "category_trends"],
  outlook: ["expected_month", "month_end_projection", "rolling_projection"],
};

// Deja solo ids conocidos, sin repetir y siempre en el mismo orden.
export function sanitizeHiddenAnalysisCards(list) {
  if (!Array.isArray(list)) return [];
  const hidden = new Set(list);
  return ANALYSIS_CARDS.map((card) => card.id)
    .filter((id) => hidden.has(id) || Boolean(MERGED_CARDS[id]?.every((old) => hidden.has(old))));
}
