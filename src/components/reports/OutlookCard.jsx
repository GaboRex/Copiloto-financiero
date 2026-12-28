import React, { useState } from "react";
import { Link } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getExpectedMonth, getOutlook } from "../../services/financial/reports.js";
import { fmtBs, fmtBsCorto, fmtFecha } from "../../services/financial/format.js";
import { Button, Card } from "../ui/primitives.jsx";
import { axisMoney, axisTick, CHART_IN, CHART_OUT, Disclosure, Empty, Legend, SegmentedControl, tooltipBox } from "./chartParts.jsx";

const HORIZONS = [{ id: "mes", name: "Hasta fin de mes" }, { id: "30", name: "Próximos 30 días" }];
const RECURRING_URL = "/movimientos?nuevo=recurrente";
const LINE = "rgb(var(--teal))";

// El saldo que tendrías cada día. Los puntos son cobros y pagos; el cálculo completo queda plegado.
export function OutlookCard({ onSetup }) {
  const state = useFinanceState();
  const [horizon, setHorizon] = useState("mes");
  const outlook = getOutlook(state, horizon);
  const currency = state.profile.currency;
  if (!outlook.available) return <Card title="Lo que viene"><Empty text="Añade una cuenta para calcular cómo se moverá tu saldo." /></Card>;
  const overdue = getExpectedMonth(state).payments.filter((item) => item.overdue);
  const signed = (value) => `${value < 0 ? "−" : "+"} ${fmtBs(Math.abs(value), currency)}`;
  const items = [...outlook.incomes.map((item) => ({ ...item, delta: item.amount })), ...outlook.payments.map((item) => ({ ...item, delta: -item.amount }))].sort((a, b) => a.date - b.date);
  const negative = outlook.lowest.balance < 0;
  const last = outlook.points.length - 1;
  const ticks = [...new Set((last < 6 ? [0, last] : [0, Math.round(last / 2), last]))].map((index) => outlook.points[index].date);

  return <Card title="Lo que viene">
    <SegmentedControl label="Hasta cuándo" options={HORIZONS} value={horizon} onChange={setHorizon} />
    <p className="mt-4 text-sm">El {fmtFecha(outlook.endDate)} tendrías <strong className={`font-display text-xl font-semibold ${outlook.end < 0 ? "text-brick" : "text-teal"}`}>{fmtBsCorto(outlook.end, currency)}</strong>.</p>
    {negative ? <p className="mt-2 flex items-start gap-2 rounded-lg bg-brick/10 px-3 py-2 text-sm text-brick"><TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />El {fmtFecha(outlook.lowest.date)} no te alcanzaría: te faltarían {fmtBsCorto(-outlook.lowest.balance, currency)}.</p> : null}
    {outlook.points.length > 1 ? <>
      <div className="mt-3" aria-hidden="true"><ResponsiveContainer width="100%" height={210}><AreaChart data={outlook.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
        <XAxis dataKey="date" ticks={ticks} interval={0} tick={({ x, y, payload }) => <text x={x} y={y + 10} fontSize={11} fill="rgb(var(--ink-soft))" textAnchor={payload.value === ticks[0] ? "start" : payload.value === ticks.at(-1) ? "end" : "middle"}>{payload.value === ticks[0] ? "Hoy" : fmtFecha(payload.value)}</text>} tickLine={false} axisLine={false} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickCount={4} tickFormatter={axisMoney} />
        {negative ? <ReferenceLine y={0} stroke="rgb(var(--brick))" /> : null}
        <Tooltip cursor={{ stroke: "rgb(var(--ink-soft))" }} content={({ active, payload }) => active && payload?.length ? <OutlookTooltip point={payload[0].payload} currency={currency} signed={signed} /> : null} />
        <Area dataKey="balance" type="linear" stroke={LINE} strokeWidth={2.5} fill={LINE} fillOpacity={0.1} isAnimationActive={false} activeDot={{ r: 5 }}
          dot={({ cx, cy, payload }) => {
            if (!payload.events.length) return <g key={payload.date} />;
            const net = payload.events.reduce((sum, event) => sum + event.delta, 0);
            return <circle key={payload.date} cx={cx} cy={cy} r={5} fill={net >= 0 ? CHART_IN : CHART_OUT} fillOpacity={1} stroke="rgb(var(--paper))" strokeWidth={2} />;
          }} />
      </AreaChart></ResponsiveContainer></div>
      {items.length ? <div className="mt-2"><Legend items={[{ name: "Cobros", color: CHART_IN }, { name: "Pagos", color: CHART_OUT }]} /></div> : null}
    </> : null}
    {overdue.length ? <p className="mt-3 rounded-lg bg-ochre/15 px-3 py-2 text-sm text-ochre-ink">{overdue.map((item) => item.name).join(", ")}: {overdue.length === 1 ? "su fecha ya pasó y no está registrado" : "sus fechas ya pasaron y no están registrados"}. Si aún no pagaste, resta {fmtBs(overdue.reduce((sum, item) => sum + item.amount, 0), currency)}.</p> : null}
    {outlook.missing.length ? <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-ink-soft">Es parcial. Falta: {outlook.missing.join(", ")}.</p><Button size="sm" variant="secondary" onClick={onSetup}>Completar datos</Button></div> : null}
    <Disclosure label="Ver cómo se calcula" openLabel="Ocultar el cálculo">
      <dl className="text-sm">
        <Row label="Tienes hoy" value={fmtBs(outlook.initial, currency)} />
        <Row label="Por cobrar" value={signed(outlook.pendingIncome)} />
        <Row label="Pagos fijos, deudas y metas" value={signed(-outlook.pendingPayments)} />
        <Row label="Gastos del día a día" value={signed(-outlook.variable)} />
        <Row label="Te quedarían" value={fmtBs(outlook.end, currency)} strong />
      </dl>
      {items.length ? <ul className="mt-3 text-sm">{items.map((item) => <li key={item.id} className="flex items-baseline gap-3 py-1.5 border-b border-dotted border-line last:border-none">
        <span className="w-14 shrink-0 text-xs text-ink-soft">{fmtFecha(item.date)}</span><span className="flex-1 min-w-0 truncate">{item.name}</span><span className="tabular-nums whitespace-nowrap">{signed(item.delta)}</span>
      </li>)}</ul> : null}
      {outlook.confidenceIssues.length ? <p className="mt-3 text-xs text-ochre-ink">Para afinarla falta {outlook.confidenceIssues.join(", ")}.</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><Button size="sm" variant="secondary" onClick={onSetup}>Ajustar el cálculo</Button><Link to={RECURRING_URL} className="text-sm text-ochre-ink underline underline-offset-2">Editar cobros y pagos fijos</Link></div>
    </Disclosure>
  </Card>;
}

function Row({ label, value, strong }) {
  return <div className={`flex justify-between gap-3 py-1 ${strong ? "mt-1 border-t border-line pt-2 font-semibold" : ""}`}><dt className={strong ? "" : "text-ink-soft"}>{label}</dt><dd className="tabular-nums whitespace-nowrap">{value}</dd></div>;
}

function OutlookTooltip({ point, currency, signed }) {
  return <div className={tooltipBox}>
    <p className="text-ink-soft">{fmtFecha(point.date)}</p>
    <p className="font-semibold tabular-nums">{fmtBs(point.balance, currency)}</p>
    {point.events.map((event) => <p key={event.id} className="mt-1 flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: event.delta >= 0 ? CHART_IN : CHART_OUT }} />{event.name} <span className="tabular-nums">{signed(event.delta)}</span></p>)}
  </div>;
}
