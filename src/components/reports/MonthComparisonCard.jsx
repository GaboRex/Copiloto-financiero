import React, { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getCategoryChanges, getMonthRace } from "../../services/financial/reports.js";
import { fmtBs, fmtBsCorto } from "../../services/financial/format.js";
import { Card } from "../ui/primitives.jsx";
import { axisMoney, axisTick, CHART_IN, CHART_OUT, Empty, Legend, linkClass, SegmentedControl, tooltipBox } from "./chartParts.jsx";

const VIEWS = [{ id: "gasto", name: "Gastos" }, { id: "ingreso", name: "Ingresos" }, { id: "categorias", name: "Categorías" }];
const BEFORE = "rgb(var(--line-strong))";
const ROWS_SHOWN = 5;

// Este mes frente al anterior en los mismos días: la carrera de gastos o ingresos, o qué categorías cambiaron.
export function MonthComparisonCard() {
  const state = useFinanceState();
  const [view, setView] = useState("gasto");
  return <Card title="Frente al mes pasado">
    <SegmentedControl label="Qué comparar" options={VIEWS} value={view} onChange={setView} />
    <div key={view} className="tab-panel mt-4">{view === "categorias" ? <CategoryChanges state={state} /> : <MonthRace state={state} type={view} />}</div>
  </Card>;
}

function MonthRace({ state, type }) {
  const race = getMonthRace(state, type);
  const currency = state.profile.currency;
  if (!race.hasCurrent && !race.hasPrevious) return <Empty text={`Registra tus ${type === "gasto" ? "gastos" : "ingresos"} para ver cómo avanza tu mes.`} />;
  const color = type === "gasto" ? CHART_OUT : CHART_IN;
  const verb = type === "gasto" ? "Gastaste" : "Recibiste";
  const good = type === "gasto" ? race.difference < 0 : race.difference > 0;
  const series = [{ key: "actual", name: `Este mes (${race.currentMonth})`, color }, ...(race.hasPrevious ? [{ key: "anterior", name: `Mes pasado (${race.previousMonth})`, color: BEFORE }] : [])];
  return <>
    <p className="text-sm">{!race.hasPrevious ? `El próximo mes podrás comparar: en ${race.previousMonth} no hay ${type === "gasto" ? "gastos" : "ingresos"} registrados.`
      : Math.abs(race.difference) < 0.01 ? `Vas igual que a esta altura de ${race.previousMonth}.`
      : <>{verb} <strong className={`font-display text-xl font-semibold ${good ? "text-teal" : "text-brick"}`}>{fmtBsCorto(Math.abs(race.difference), currency)} {race.difference > 0 ? "más" : "menos"}</strong> que a esta altura de {race.previousMonth}.</>}</p>
    <div className="mt-3" aria-hidden="true"><ResponsiveContainer width="100%" height={210}><LineChart data={race.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer={false}>
      <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
      <XAxis dataKey="day" tick={axisTick} tickLine={false} axisLine={false} ticks={[1, 10, 20, race.points.length]} />
      <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickCount={4} tickFormatter={axisMoney} />
      <Tooltip cursor={{ stroke: "rgb(var(--ink-soft))" }} content={({ active, payload, label }) => active && payload?.length ? <div className={tooltipBox}>
        <p className="font-semibold">Hasta el día {label}</p>
        {series.map((item) => payload[0].payload[item.key] == null ? null : <p key={item.key} className="mt-1 flex items-center gap-2"><span className="h-0.5 w-3 rounded" style={{ backgroundColor: item.color }} /><strong className="tabular-nums">{fmtBs(payload[0].payload[item.key], currency)}</strong><span className="text-ink-soft">{item.key === "actual" ? "este mes" : "mes pasado"}</span></p>)}
      </div> : null} />
      {race.hasPrevious ? <Line dataKey="anterior" stroke={BEFORE} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} /> : null}
      <Line dataKey="actual" stroke={color} strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
      <ReferenceDot x={race.today} y={race.current} r={5} fill={color} stroke="rgb(var(--paper))" strokeWidth={2} />
    </LineChart></ResponsiveContainer></div>
    <div className="mt-2"><Legend items={series} /></div>
    <p className="sr-only">Este mes {fmtBs(race.current, currency)}; mes pasado en los mismos días {fmtBs(race.previous, currency)}.</p>
  </>;
}

// Barras a la derecha: gastas más; a la izquierda: gastas menos. Los montos exactos, al tocar.
function CategoryChanges({ state }) {
  const [open, setOpen] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const currency = state.profile.currency;
  const changes = getCategoryChanges(state);
  if (!changes.length) return <Empty text="Se necesitan gastos en los mismos días de ambos meses para comparar." />;
  const max = Math.max(...changes.map((item) => Math.abs(item.difference)), 1);
  const rows = showAll ? changes : changes.slice(0, ROWS_SHOWN);
  return <>
    <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_5.5rem] gap-2 text-xs text-ink-soft"><span /><span className="flex justify-between gap-1"><span>Gastas menos</span><span>Gastas más</span></span><span /></div>
    <ul>{rows.map((item) => {
      const width = `${(Math.abs(item.difference) / max) * 50}%`;
      const same = Math.abs(item.difference) < 0.01;
      const up = item.difference > 0;
      return <li key={item.categoryId}>
        <button type="button" aria-expanded={open === item.categoryId} onClick={() => setOpen(open === item.categoryId ? null : item.categoryId)} className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,7rem)_minmax(0,1fr)_5.5rem] items-center gap-2 rounded-lg px-2 min-h-[44px] text-left text-sm hover:bg-paper-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
          <span className="truncate">{item.name}</span>
          <span aria-hidden="true" className="relative h-4"><span className="absolute inset-y-[-6px] left-1/2 w-px bg-line-strong" />{same ? null : <span className={`absolute inset-y-0 ${up ? "left-1/2 rounded-r bg-brick" : "right-1/2 rounded-l bg-teal"}`} style={{ width }} />}</span>
          <span className="text-right tabular-nums whitespace-nowrap">{same ? "Igual" : `${up ? "+" : "−"} ${fmtBsCorto(Math.abs(item.difference), currency)}`}</span>
        </button>
        {open === item.categoryId ? <p className="tab-panel pb-2 text-sm text-ink-soft">Antes {fmtBs(item.previous, currency)}, ahora <strong className="text-ink">{fmtBs(item.current, currency)}</strong>.</p> : null}
      </li>;
    })}</ul>
    {changes.length > ROWS_SHOWN ? <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={`${linkClass} -mx-2 mt-1`}>{showAll ? "Ver menos" : `Ver las ${changes.length} categorías`}</button> : null}
  </>;
}
