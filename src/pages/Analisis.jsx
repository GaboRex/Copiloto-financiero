import React, { Children, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Button, Card, Modal } from "../components/ui/primitives.jsx";
import { FinancialHealthSetupForm, ProjectionSetupForm } from "../components/finance/AnalysisSetupForms.jsx";
import { AnalysisCardsForm } from "../components/finance/AnalysisCardsForm.jsx";
import { CategoryDonutCard } from "../components/reports/CategoryDonutCard.jsx";
import { MonthComparisonCard } from "../components/reports/MonthComparisonCard.jsx";
import { OutlookCard } from "../components/reports/OutlookCard.jsx";
import { IncomeStatementCard } from "../components/reports/IncomeStatementCard.jsx";
import { HealthCard } from "../components/reports/HealthCard.jsx";
import { InsightsCard } from "../components/reports/InsightsCard.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { ANALYSIS_CARDS } from "../services/financial/analysisCards.js";

// Cada tarjeta responde una pregunta con un gráfico; los números exactos aparecen al tocar.
// Orden: en qué se va el dinero, cómo voy, qué viene, cómo ha sido y qué puedo mejorar.
export default function Analisis() {
  const state = useFinanceState();
  const [params, setParams] = useSearchParams();
  const [setup, setSetup] = useState(params.get("config") || null);
  const [customizing, setCustomizing] = useState(false);
  const visible = (id) => !state.hiddenAnalysisCards.includes(id);
  const visibleCount = ANALYSIS_CARDS.filter((card) => visible(card.id)).length;
  useEffect(() => { const value = params.get("config"); if (value === "health" || value === "projection") setSetup(value); }, [params]);
  function closeSetup() { setSetup(null); if (params.has("config")) { const next = new URLSearchParams(params); next.delete("config"); setParams(next, { replace: true }); } }
  const closeCustomizing = useCallback(() => setCustomizing(false), []);
  return <div className="flex flex-col gap-5">
    <div className="flex items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-semibold">Análisis</h1>
      <Button variant="secondary" size="sm" onClick={() => setCustomizing(true)}><SlidersHorizontal size={14} aria-hidden="true" />Personalizar{visibleCount < ANALYSIS_CARDS.length ? ` (${visibleCount} de ${ANALYSIS_CARDS.length})` : ""}</Button>
    </div>
    {visibleCount === 0 ? <Card><p className="font-medium">Ocultaste todos los gráficos</p><p className="text-sm text-ink-soft mt-2">Elige al menos uno para volver a ver tu análisis.</p><Button className="mt-4" size="sm" onClick={() => setCustomizing(true)}>Elegir gráficos</Button></Card> : null}
    {visible("inflows_outflows") ? <CategoryDonutCard /> : null}
    <CardRow>
      {visible("month_comparison") ? <MonthComparisonCard /> : null}
      {visible("outlook") ? <OutlookCard onSetup={() => setSetup("projection")} /> : null}
    </CardRow>
    {visible("income_statement") ? <IncomeStatementCard /> : null}
    <CardRow>
      {visible("financial_health") ? <HealthCard onSetup={() => setSetup("health")} /> : null}
      {visible("insights") ? <InsightsCard /> : null}
    </CardRow>
    <SectionGuide section="analysis" autoOpen={!setup} />
    <Modal open={customizing} onClose={closeCustomizing} title="Personalizar Análisis"><AnalysisCardsForm onSuccess={closeCustomizing} /></Modal>
    <Modal open={setup === "health"} onClose={closeSetup} title="Configurar salud financiera"><FinancialHealthSetupForm onSuccess={closeSetup} /></Modal>
    <Modal open={setup === "projection"} onClose={closeSetup} title="Configurar proyección"><ProjectionSetupForm onSuccess={closeSetup} /></Modal>
  </div>;
}

// Fila de dos columnas; si solo queda una tarjeta visible, ocupa todo el ancho.
function CardRow({ children }) {
  const count = Children.toArray(children).length;
  if (!count) return null;
  return <div className={`grid grid-cols-1 gap-5 [&>*]:min-w-0 ${count > 1 ? "lg:grid-cols-2" : ""}`}>{children}</div>;
}
