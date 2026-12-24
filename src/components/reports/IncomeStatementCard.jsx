import React, { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getIncomeStatement } from "../../services/financial/reports.js";
import { fmtBs } from "../../services/financial/format.js";
import { Card, Select } from "../ui/primitives.jsx";
import { CHART_IN, CHART_OUT, chartTooltip, PeriodNav, SegmentedControl, Swatch } from "./chartParts.jsx";

const GRANULARITIES = [{ id: "dia", name: "Por día" }, { id: "mes", name: "Por mes" }, { id: "anio", name: "Por año" }];
const plain = (value) => (value ? value.toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–");
const axisLabel = (value) => Number(value).toLocaleString("es-BO");

// Estado de resultados personal: ingresos − gastos a lo largo del tiempo, con detalle por categoría.
export function IncomeStatementCard() {
  const state = useFinanceState();
  const [granularity, setGranularity] = useState("mes");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState("");
  const report = getIncomeStatement(state, granularity, offset);
  const money = (value) => fmtBs(value, state.profile.currency);
  const rows = [...report.ingresos.rows, ...report.gastos.rows];
  // Si la categoría elegida no tiene datos en este periodo se vuelve a mostrar el total.
  const row = rows.find((item) => item.key === selected) || null;
  const series = row
    ? [{ key: "valor", name: row.name, color: row.type === "ingreso" ? CHART_IN : CHART_OUT, values: row.values }]
    : [{ key: "ingresos", name: "Ingresos", color: CHART_IN, values: report.ingresos.values }, { key: "gastos", name: "Gastos", color: CHART_OUT, values: report.gastos.values }];
  const data = report.columns.map((column, index) => ({ label: column.label, fullLabel: column.fullLabel, ...Object.fromEntries(series.map((item) => [item.key, item.values[index]])) }));

  return <Card title="Estado de resultados personal">
    <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,14rem)] md:items-center">
      <SegmentedControl label="Agrupar" options={GRANULARITIES} value={granularity} onChange={(next) => { setGranularity(next); setOffset(0); }} />
      {granularity === "anio" ? <p className="text-sm font-medium text-center py-2">{report.label}</p> : <PeriodNav label={report.label} offset={offset} onChange={setOffset} />}
      <Select aria-label="Categoría del gráfico" value={row ? selected : ""} onChange={(event) => setSelected(event.target.value)} className="w-full">
        <option value="">Todas las categorías</option>
        {[["Ingresos", report.ingresos.rows], ["Gastos", report.gastos.rows]].map(([name, items]) => items.length ? <optgroup key={name} label={name}>{items.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}</optgroup> : null)}
      </Select>
    </div>
    {!report.hasData ? <p className="text-ink-soft text-sm py-10 text-center">No hay ingresos ni gastos en este periodo.</p> : <>
      <div className="mt-4 flex justify-center gap-4 text-xs text-ink-soft">{series.map((item) => <span key={item.key} className="inline-flex items-center gap-1.5"><Swatch color={item.color} />{item.name}</span>)}</div>
      <div aria-hidden="true"><ResponsiveContainer width="100%" height={240}><BarChart data={data} barGap={2} margin={{ top: 12, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "rgb(var(--ink-soft))" }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11, fill: "rgb(var(--ink-soft))" }} tickLine={false} axisLine={false} width={52} tickFormatter={axisLabel} />
        <ReferenceLine y={0} stroke="rgb(var(--line-strong))" />
        <Tooltip {...chartTooltip} formatter={money} labelFormatter={(label, payload) => payload?.[0]?.payload.fullLabel || label} />
        {series.map((item) => <Bar key={item.key} dataKey={item.key} name={item.name} fill={item.color} maxBarSize={24} radius={[4, 4, 0, 0]} />)}
      </BarChart></ResponsiveContainer></div>
      <StatementTable report={report} currency={state.profile.currency} />
    </>}
  </Card>;
}

function StatementTable({ report, currency }) {
  const firstCell = "sticky left-0 z-[1] bg-paper pr-3 text-left";
  const line = (key, name, values, total, className = "", cellClass = () => "") => <tr key={key} className={`border-b border-dotted border-line ${className}`}>
    <th scope="row" className={`${firstCell} py-1.5 [font-weight:inherit] max-w-[10rem] truncate`}>{name}</th>
    {values.map((value, index) => <td key={report.columns[index].key} className={`px-2 text-right tabular-nums whitespace-nowrap ${cellClass(value)}`}>{plain(value)}</td>)}
    <td className={`pl-2 text-right font-semibold tabular-nums whitespace-nowrap ${cellClass(total)}`}>{plain(total)}</td>
  </tr>;
  const section = (title, group) => <>
    {group.rows.map((row) => line(row.key, row.name, row.values, row.total))}
    {line(title, `Total ${title}`, group.values, group.total, "font-semibold")}
  </>;
  return <>
    <p className="mt-4 text-xs text-ink-soft">Montos en {currency === "USD" ? "USD" : "Bs"}. El saldo inicial de tus cuentas cuenta como ingreso. No incluye ajustes ni traspasos.</p>
    <div className="mt-2 overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" tabIndex={0} role="region" aria-label="Tabla del estado de resultados">
    <table className="w-full text-xs">
      <thead><tr className="border-b border-line text-ink-soft">
        <th scope="col" className={`${firstCell} py-2 font-medium`}>Categoría</th>
        {report.columns.map((column) => <th key={column.key} scope="col" className="px-2 text-right font-medium">{column.label}</th>)}
        <th scope="col" className="pl-2 text-right font-medium">Total</th>
      </tr></thead>
      <tbody>
        {section("ingresos", report.ingresos)}
        {section("gastos", report.gastos)}
        {line("resultado", "Resultado", report.resultado.values, report.resultado.total, "font-semibold text-sm", (value) => (value < 0 ? "text-brick" : value > 0 ? "text-teal" : ""))}
      </tbody>
    </table>
    </div>
  </>;
}
