import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector } from "recharts";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getCategoryDetail, getInflowsOutflows, getPeriodRange, PERIODS } from "../../services/financial/reports.js";
import { fmtBs, fmtBsCorto, fmtFecha, fmtPct, fmtRango } from "../../services/financial/format.js";
import { Card, Select } from "../ui/primitives.jsx";
import { CHART_IN, CHART_OUT, linkClass, PeriodNav, SegmentedControl, Swatch } from "./chartParts.jsx";

const VIEWS = [{ id: "gastos", name: "Gastos" }, { id: "ingresos", name: "Ingresos" }, { id: "ambos", name: "Ambos" }];
const TITLES = { gastos: "¿En qué se va tu dinero?", ingresos: "¿De dónde viene tu dinero?", ambos: "¿Cuánto entra y cuánto sale?" };
const ROWS_SHOWN = 6;

// La torta que abre Análisis. Tocar una parte o su fila abre el detalle de esa categoría;
// en "Ambos", tocar Ingresos o Gastos entra a sus categorías.
export function CategoryDonutCard() {
  const state = useFinanceState();
  const [period, setPeriod] = useState("mes");
  const [offset, setOffset] = useState(0);
  const [chosenView, setChosenView] = useState(null);
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const range = getPeriodRange(period, offset);
  const data = getInflowsOutflows(state, range.start, range.end);
  const currency = state.profile.currency;
  // Hasta que la persona elija, se abre en lo que sí tiene datos.
  const view = chosenView || (data.gastos > 0 || !data.ingresos ? "gastos" : "ingresos");
  const slices = view === "gastos" ? data.gastosPorCategoria : view === "ingresos" ? data.ingresosPorCategoria : [
    { categoryId: "ingresos", name: "Ingresos", amount: data.ingresos, color: CHART_IN },
    { categoryId: "gastos", name: "Gastos", amount: data.gastos, color: CHART_OUT },
  ].filter((item) => item.amount > 0);
  const total = slices.reduce((sum, item) => sum + item.amount, 0);
  const active = slices.find((item) => item.categoryId === hovered) || slices.find((item) => item.categoryId === selected) || null;
  const center = active ? { label: active.name, value: active.amount, note: `${fmtPct(active.amount / total)} del total` }
    : view === "ambos" ? { label: data.resultado < 0 ? "Te faltó" : "Te quedó", value: Math.abs(data.resultado), negative: data.resultado < 0 }
    : { label: view === "gastos" ? "Gastaste" : "Recibiste", value: total };
  const selectedIndex = slices.findIndex((item) => item.categoryId === selected);
  const rows = showAll || selectedIndex >= ROWS_SHOWN ? slices : slices.slice(0, ROWS_SHOWN);

  function changeView(next) { setChosenView(next); setSelected(null); setHovered(null); setShowAll(false); }
  function choose(id) {
    if (view === "ambos") return changeView(id);
    setHovered(null);
    setSelected(selected === id ? null : id);
  }

  const periodSelect = <Select aria-label="Periodo" value={period} onChange={(event) => { setPeriod(event.target.value); setOffset(0); }} className="ml-3 shrink-0">{PERIODS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>;
  return <Card title={TITLES[view]} action={periodSelect}>
    <div className="grid gap-2 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-center md:gap-10">
      <SegmentedControl label="Qué mostrar" options={VIEWS} value={view} onChange={changeView} />
      <div className="md:w-full md:max-w-xs"><PeriodNav label={range.label} offset={offset} onChange={setOffset} /></div>
    </div>
    {slices.length ? <div className="mt-5 grid items-start gap-5 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:gap-10">
      <div>
        <div className="relative mx-auto h-[248px] w-full max-w-[260px]" aria-hidden="true">
          <div key={`${view}-${period}-${offset}`} className="donut-in h-full"><ResponsiveContainer width="100%" height="100%"><PieChart>
            <Pie data={slices} dataKey="amount" nameKey="name" rootTabIndex={-1} startAngle={90} endAngle={-270} innerRadius={82} outerRadius={112} paddingAngle={slices.length > 1 ? 2 : 0} cornerRadius={3} stroke="none"
              isAnimationActive={false}
              activeIndex={active ? slices.indexOf(active) : -1} activeShape={(props) => <Sector {...props} outerRadius={props.outerRadius + 7} />}
              onClick={(_, index) => choose(slices[index].categoryId)} onMouseEnter={(_, index) => setHovered(slices[index].categoryId)} onMouseLeave={() => setHovered(null)}>
              {slices.map((item) => <Cell key={item.categoryId} fill={item.color} fillOpacity={active && active !== item ? 0.35 : 1} className="cursor-pointer outline-none transition-[fill-opacity] duration-200" />)}
            </Pie>
          </PieChart></ResponsiveContainer></div>
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div className="w-[142px]">
            <p className="text-xs text-ink-soft line-clamp-2">{center.label}</p>
            <p className={`font-display text-xl font-semibold leading-tight ${center.negative ? "text-brick" : ""}`}>{fmtBsCorto(center.value, currency)}</p>
            {center.note ? <p className="text-xs text-ink-soft">{center.note}</p> : null}
          </div></div>
        </div>
        <p className="mt-2 text-center text-xs text-ink-soft">{view === "ambos" ? "Toca una parte para ver sus categorías" : "Toca una parte para ver el detalle"}</p>
      </div>
      <div>
        <ul>{rows.map((item) => {
          const open = item.categoryId === selected;
          return <li key={item.categoryId} className="border-b border-line last:border-none">
            <button type="button" aria-expanded={view === "ambos" ? undefined : open} onClick={() => choose(item.categoryId)} onMouseEnter={() => setHovered(item.categoryId)} onMouseLeave={() => setHovered(null)}
              className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 min-h-[44px] text-left text-sm transition-colors hover:bg-paper-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${open ? "font-semibold" : ""}`}>
              <Swatch color={item.color} /><span className="flex-1 min-w-0 truncate">{item.name}</span>
              <span className="tabular-nums whitespace-nowrap">{fmtBsCorto(item.amount, currency)}</span>
              {view === "ambos" ? <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ink-soft" /> : <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-ink-soft motion-safe:transition-transform motion-safe:duration-200 ${open ? "rotate-180" : ""}`} />}
            </button>
            {open ? <CategoryDetail state={state} type={view === "gastos" ? "gasto" : "ingreso"} categoryId={item.categoryId} period={period} offset={offset} /> : null}
          </li>;
        })}</ul>
        {slices.length > ROWS_SHOWN && selectedIndex < ROWS_SHOWN ? <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={`${linkClass} -mx-2 mt-1`}>{showAll ? "Ver menos" : `Ver las ${slices.length} categorías`}</button> : null}
      </div>
    </div> : <p className="text-ink-soft text-sm py-12 text-center">No hay {view === "ambos" ? "movimientos" : view} en este periodo.</p>}
  </Card>;
}

function CategoryDetail({ state, type, categoryId, period, offset }) {
  const currency = state.profile.currency;
  const detail = getCategoryDetail(state, type, categoryId, period, offset);
  const { previousRange, previous, difference } = detail;
  const when = previousRange.partial || period === "semana" ? fmtRango(previousRange.start, previousRange.end) : previousRange.label.toLowerCase();
  return <div className="tab-panel pb-3 pl-5 text-sm">
    <p>{previous === 0 ? `No hubo nada en esta categoría en ${when}.`
      : Math.abs(difference) < 0.01 ? `Igual que en ${when}.`
      : <><strong>{fmtBsCorto(Math.abs(difference), currency)} {difference > 0 ? "más" : "menos"}</strong> que en {when}.</>}</p>
    <ul className="mt-2 text-ink-soft">{detail.top.map((item) => <li key={item.id} className="flex items-baseline gap-3 py-1">
      <span className="w-14 shrink-0 text-xs">{fmtFecha(item.date)}</span><span className="flex-1 min-w-0 truncate">{item.description}</span><span className="tabular-nums whitespace-nowrap">{fmtBs(item.amount, currency)}</span>
    </li>)}</ul>
    <Link to={`/movimientos?categoria=${encodeURIComponent(categoryId)}`} className={`${linkClass} -ml-2`}>Ver todos en Movimientos<ChevronRight size={16} aria-hidden="true" /></Link>
  </div>;
}
