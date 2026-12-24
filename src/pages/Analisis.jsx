import React, { Children, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Button, Card, Modal, ProgressBar } from "../components/ui/primitives.jsx";
import { InsightCard } from "../components/finance/cards.jsx";
import { FinancialHealthSetupForm, ProjectionSetupForm } from "../components/finance/AnalysisSetupForms.jsx";
import { AnalysisCardsForm } from "../components/finance/AnalysisCardsForm.jsx";
import { ExpectedMonthCard } from "../components/reports/ExpectedMonthCard.jsx";
import { InflowsOutflowsCard } from "../components/reports/InflowsOutflowsCard.jsx";
import { IncomeStatementCard } from "../components/reports/IncomeStatementCard.jsx";
import { chartTooltip } from "../components/reports/chartParts.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { ANALYSIS_CARDS } from "../services/financial/analysisCards.js";
import { calculateFinancialHealth, getCategoryTrends } from "../services/financial/calculations.js";
import { getFinancialDataReadiness } from "../services/financial/readiness.js";
import { generateInsights } from "../services/financial/insights.js";
import { fmtBs, fmtPct, fmtRango } from "../services/financial/format.js";

const HEALTH_LABELS = { flujoCaja: "Lo que te sobra al mes", reserva: "Ahorro de respaldo", endeudamiento: "Peso de tus deudas", planificacion: "Planificación" };
const scoreTone = (score) => (score >= 70 ? "text-teal" : score >= 40 ? "text-ochre-ink" : "text-brick");
const trendText = (change) => (change == null ? "Sin datos del mes anterior" : Math.abs(change) < 0.005 ? "Sin cambios" : `${change > 0 ? "↑" : "↓"} ${fmtPct(Math.abs(change))}`);

export default function Analisis() {
  const state = useFinanceState();
  const [params, setParams] = useSearchParams();
  const [setup, setSetup] = useState(params.get("config") || null);
  const [customizing, setCustomizing] = useState(false);
  const visible = (id) => !state.hiddenAnalysisCards.includes(id);
  const visibleCount = ANALYSIS_CARDS.filter((card) => visible(card.id)).length;
  const readiness = getFinancialDataReadiness(state);
  const health = calculateFinancialHealth(state);
  const trends = getCategoryTrends(state);
  const insights = generateInsights(state);
  const comparison = readiness.comparison;
  useEffect(() => { const value = params.get("config"); if (value === "health" || value === "projection") setSetup(value); }, [params]);
  function closeSetup() { setSetup(null); if (params.has("config")) { const next = new URLSearchParams(params); next.delete("config"); setParams(next, { replace: true }); } }
  const closeCustomizing = useCallback(() => setCustomizing(false), []);
  const comparisonData = comparison.available ? [
    { name: "Ingresos", actual: comparison.current.ingresos, anterior: comparison.previous.ingresos },
    { name: "Gastos", actual: comparison.current.gastos, anterior: comparison.previous.gastos },
    { name: "Balance neto", actual: comparison.current.balanceNeto, anterior: comparison.previous.balanceNeto },
  ] : [];
  const projections = [
    visible("month_end_projection") ? <ProjectionCard key="month_end" title="Cómo terminarías el mes" projection={readiness.monthEndProjection} state={state} onSetup={() => setSetup("projection")} /> : null,
    visible("rolling_projection") ? <ProjectionCard key="rolling" title="En los próximos 30 días" projection={readiness.rollingProjection} state={state} onSetup={() => setSetup("projection")} /> : null,
  ].filter(Boolean);
  return <div className="flex flex-col gap-5">
    <div className="flex items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-semibold">Análisis</h1>
      <Button variant="secondary" size="sm" onClick={() => setCustomizing(true)}><SlidersHorizontal size={14} aria-hidden="true" />Personalizar{visibleCount < ANALYSIS_CARDS.length ? ` (${visibleCount} de ${ANALYSIS_CARDS.length})` : ""}</Button>
    </div>
    {visibleCount === 0 ? <Card><p className="font-medium">Ocultaste todos los gráficos</p><p className="text-sm text-ink-soft mt-2">Elige al menos uno para volver a ver tu análisis.</p><Button className="mt-4" size="sm" onClick={() => setCustomizing(true)}>Elegir gráficos</Button></Card> : null}
    <CardRow className="items-start">
      {visible("expected_month") ? <ExpectedMonthCard /> : null}
      {visible("inflows_outflows") ? <InflowsOutflowsCard /> : null}
    </CardRow>
    {visible("income_statement") ? <IncomeStatementCard /> : null}
    <CardRow>
      {visible("comparison") ? <Card title={comparison.label}>{!comparison.available ? <Empty text="Se necesitan ingresos y gastos reales en ambos periodos equivalentes. Los saldos iniciales y ajustes no cuentan." /> : <><p className="text-xs text-ink-soft mb-2">{fmtRango(comparison.current.start, comparison.current.end)} frente a {fmtRango(comparison.previous.start, comparison.previous.end)} · {comparison.partial ? "mismos días de cada mes" : "meses completos"} · precisión {comparison.confidence}</p><ResponsiveContainer width="100%" height={220}><BarChart data={comparisonData} barGap={4}><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} width={52} tickFormatter={(value) => Number(value).toLocaleString("es-BO")} /><Tooltip {...chartTooltip} formatter={(value) => fmtBs(value, state.profile.currency)} /><Bar dataKey="anterior" fill="rgb(var(--chart-muted))" name="Mes anterior" radius={[4, 4, 0, 0]} /><Bar dataKey="actual" fill="rgb(var(--teal))" name="Este mes" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer><div className="flex justify-center gap-4 text-xs text-ink-soft mb-2"><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-[rgb(var(--chart-muted))]" />Mes anterior</span><span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-teal" />Este mes</span></div><dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">{comparisonData.map((item) => <div key={item.name}><dt className="text-ink-soft">{item.name}</dt><dd className="font-medium tabular-nums text-ink">{fmtBs(item.actual, state.profile.currency)}</dd><dd className="text-ink-soft tabular-nums">antes {fmtBs(item.anterior, state.profile.currency)}</dd></div>)}</dl></>}</Card> : null}
      {visible("category_trends") ? <Card title="Tendencias por categoría"><div className="flex flex-col">{trends.length ? trends.map((item) => <div key={item.categoryId} className="grid sm:grid-cols-[1fr_auto] gap-2 py-2 border-b border-dotted border-line last:border-none text-sm"><span>{item.name}</span><span className={item.change == null || Math.abs(item.change) < 0.005 ? "text-ink-soft" : item.change > 0 ? "text-brick" : "text-teal"}>{trendText(item.change)} · {fmtBs(item.previous, state.profile.currency)} → {fmtBs(item.current, state.profile.currency)}</span></div>) : <Empty text="Aún no hay dos periodos equivalentes con muestras suficientes." />}</div></Card> : null}
    </CardRow>

    {/* Con Salud financiera visible, las proyecciones se apilan a su lado; sin ella, ocupan la fila. */}
    <CardRow>
      {visible("financial_health") ? <Card title="Salud financiera">{!health.available ? <SetupState title="Puntaje no disponible" text={`Falta: ${health.missing.join(", ")}.`} onClick={() => setSetup("health")} /> : <><div className="flex items-baseline gap-3"><span className={`font-display text-4xl font-semibold ${scoreTone(health.score)}`}>{health.score}%</span><span className="text-xs text-ink-soft">Precisión {health.confidence}</span></div><p className="text-sm text-ink-soft mt-2">{health.resumen}</p><div className="mt-4 flex flex-col gap-4">{Object.entries(health.breakdown).map(([key, item]) => <div key={key}><div className="flex justify-between text-sm"><strong>{HEALTH_LABELS[key]} <span className="font-normal text-ink-soft">· cuenta {Math.round(item.weight * 100)}%</span></strong><span>{item.score}%</span></div><ProgressBar value={item.score} /><p className="text-xs text-ink-soft mt-1">{item.reason} {item.action}</p></div>)}</div><Button className="mt-4" size="sm" variant="secondary" onClick={() => setSetup("health")}>Editar criterios</Button></>}</Card> : null}
      {visible("financial_health") && projections.length ? <div className="flex flex-col gap-5">{projections}</div> : projections}
    </CardRow>

    {visible("insights") ? <Card title="Observaciones">{insights.length ? <div className="flex flex-col gap-4">{insights.map((item) => <InsightCard key={item.id} insight={item} />)}</div> : <Empty text="Registra movimientos reales para recibir observaciones basadas en tus datos." />}</Card> : null}
    <SectionGuide section="analysis" autoOpen={!setup} />
    <Modal open={customizing} onClose={closeCustomizing} title="Personalizar Análisis"><AnalysisCardsForm onSuccess={closeCustomizing} /></Modal>
    <Modal open={setup === "health"} onClose={closeSetup} title="Configurar salud financiera"><FinancialHealthSetupForm onSuccess={closeSetup} /></Modal>
    <Modal open={setup === "projection"} onClose={closeSetup} title="Configurar proyección"><ProjectionSetupForm onSuccess={closeSetup} /></Modal>
  </div>;
}

// Fila de dos columnas; si solo queda una tarjeta visible, ocupa todo el ancho.
function CardRow({ children, className = "" }) {
  const count = Children.toArray(children).length;
  if (!count) return null;
  return <div className={`grid grid-cols-1 gap-5 ${count > 1 ? "lg:grid-cols-2" : ""} ${className}`}>{children}</div>;
}

function ProjectionCard({ title, projection, state, onSetup }) {
  if (!projection.available) return <Card title={title}><SetupState title="Proyección no disponible" text={`Falta: ${projection.missing.join(", ")}.`} onClick={onSetup} /></Card>;
  return <Card title={title}><p className="text-xs text-ink-soft">{fmtRango(projection.startDate, projection.endDate)} · {projection.days} {projection.days === 1 ? "día" : "días"} · precisión {projection.confidence}</p><div className="mt-3 text-sm"><ValueRow label="Tienes hoy" value={projection.formula.initialBalance} state={state} /><ValueRow label="Ingresos por cobrar" value={projection.formula.expectedIncome} state={state} signed /><ValueRow label="Pagos fijos, deudas y metas" value={-projection.formula.recurringAndDebtCommitments} state={state} signed /><ValueRow label="Gastos del día a día" value={-projection.formula.variableExpenses} state={state} signed /><ValueRow label="Te quedarían" value={projection.end} state={state} strong /></div>{projection.confidenceIssues.length ? <p className="text-xs text-ochre-ink mt-3">Para afinarla falta {projection.confidenceIssues.join(", ")}.</p> : null}<details className="mt-3 text-xs"><summary className="cursor-pointer font-medium">Ver eventos del cálculo</summary><div className="mt-2 flex flex-col gap-1">{projection.timeline.map((event) => <div key={event.id} className="flex justify-between gap-2"><span>{event.date.toLocaleDateString("es-BO")} · {event.name}</span><span>{fmtBs(event.delta, state.profile.currency)}</span></div>)}</div></details><Button className="mt-3" size="sm" variant="secondary" onClick={onSetup}>Ajustar el cálculo</Button></Card>;
}
// signed: muestra "+ Bs" / "− Bs" con el signo tipográfico, sin repetirlo en la etiqueta.
function ValueRow({ label, value, state, strong, signed }) {
  const text = signed ? `${value < 0 ? "− " : "+ "}${fmtBs(Math.abs(value), state.profile.currency)}` : fmtBs(value, state.profile.currency);
  return <div className={`flex justify-between gap-3 leader-dotted py-1 ${strong ? "font-semibold border-t border-line mt-1 pt-2" : ""}`}><span>{label}</span><span className="tabular-nums whitespace-nowrap">{text}</span></div>;
}
function SetupState({ title, text, onClick }) { return <div className="py-3"><p className="font-medium">{title}</p><p className="text-sm text-ink-soft mt-2">{text}</p><Button className="mt-4" size="sm" onClick={onClick}>Completar datos</Button></div>; }
function Empty({ text }) { return <p className="text-ink-soft text-sm py-4">{text}</p>; }
