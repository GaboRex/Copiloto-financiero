import React, { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getInflowsOutflows, getPeriodRange, PERIODS } from "../../services/financial/reports.js";
import { fmtBs, fmtPct } from "../../services/financial/format.js";
import { Card } from "../ui/primitives.jsx";
import { CHART_IN, CHART_OUT, chartTooltip, PeriodNav, SegmentedControl, Swatch } from "./chartParts.jsx";

const VIEWS = [{ id: "ambos", name: "Ingresos y gastos" }, { id: "gastos", name: "Gastos" }, { id: "ingresos", name: "Ingresos" }];

// Torta del periodo elegido: ingresos frente a gastos, o uno de ellos por categoría.
export function InflowsOutflowsCard() {
  const state = useFinanceState();
  const [period, setPeriod] = useState("mes");
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState("ambos");
  const range = getPeriodRange(period, offset);
  const data = getInflowsOutflows(state, range.start, range.end);
  const money = (value) => fmtBs(value, state.profile.currency);
  const slices = view === "gastos" ? data.gastosPorCategoria : view === "ingresos" ? data.ingresosPorCategoria : [
    { categoryId: "ingresos", name: "Ingresos", amount: data.ingresos, color: CHART_IN },
    { categoryId: "gastos", name: "Gastos", amount: data.gastos, color: CHART_OUT },
  ].filter((item) => item.amount > 0);
  const total = slices.reduce((sum, item) => sum + item.amount, 0);
  const center = view === "ambos" ? { label: "Resultado", value: data.resultado } : { label: "Total", value: total };

  return <Card title="Entradas y salidas">
    <div className="flex flex-col gap-2">
      <SegmentedControl label="Periodo" options={PERIODS} value={period} onChange={(next) => { setPeriod(next); setOffset(0); }} className="!grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6" />
      <PeriodNav label={range.label} offset={offset} onChange={setOffset} />
      <SegmentedControl label="Qué mostrar" options={VIEWS} value={view} onChange={setView} />
    </div>
    {slices.length ? <div className="mt-4 grid items-center gap-4 sm:grid-cols-[190px_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[190px_minmax(0,1fr)]">
      <div className="relative mx-auto w-full max-w-[220px]" aria-hidden="true">
        <ResponsiveContainer width="100%" height={190}><PieChart>
          <Pie data={slices} dataKey="amount" nameKey="name" innerRadius={62} outerRadius={84} paddingAngle={slices.length > 1 ? 2 : 0} stroke="none">{slices.map((item) => <Cell key={item.categoryId} fill={item.color} />)}</Pie>
          <Tooltip {...chartTooltip} formatter={money} wrapperStyle={{ zIndex: 1 }} />
        </PieChart></ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><p className="text-xs text-ink-soft">{center.label}</p><p className={`font-display text-sm font-semibold tabular-nums ${center.value < 0 ? "text-brick" : ""}`}>{money(center.value)}</p></div></div>
      </div>
      <ul className="w-full text-sm">{slices.map((item) => <li key={item.categoryId} className="flex items-center gap-2 py-1.5 border-b border-dotted border-line last:border-none">
        <Swatch color={item.color} /><span className="flex-1 min-w-0 truncate">{item.name}</span>
        <span className="text-xs text-ink-soft tabular-nums">{fmtPct(item.amount / total)}</span>
        <span className="font-medium tabular-nums whitespace-nowrap">{money(item.amount)}</span>
      </li>)}</ul>
    </div> : <p className="text-ink-soft text-sm py-8 text-center">No hay {view === "ambos" ? "movimientos" : view} en este periodo.</p>}
  </Card>;
}
