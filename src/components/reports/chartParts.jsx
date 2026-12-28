import React, { useId, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button, IconButton } from "../ui/primitives.jsx";

export const CHART_IN = "rgb(var(--chart-in))";
export const CHART_OUT = "rgb(var(--chart-out))";

export const axisTick = { fontSize: 11, fill: "rgb(var(--ink-soft))" };
export const tooltipBox = "rounded-lg border border-line-strong bg-paper px-3 py-2 text-xs shadow-card";
export const linkClass = "inline-flex items-center gap-0.5 rounded px-2 min-h-[44px] sm:min-h-[36px] text-sm font-medium text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal";

// Eje en miles sin decimales: 1.500, 12 mil.
export const axisMoney = (value) => (Math.abs(value) >= 10000 ? `${(value / 1000).toLocaleString("es-BO", { maximumFractionDigits: 1 })} mil` : Number(value).toLocaleString("es-BO"));

// Tooltip de Recharts con los colores del tema (por defecto es blanco también en oscuro).
export const chartTooltip = {
  contentStyle: { background: "rgb(var(--paper))", border: "1px solid rgb(var(--line-strong))", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "rgb(var(--ink))", fontWeight: 600 },
  itemStyle: { color: "rgb(var(--ink))" },
  cursor: { fill: "rgb(var(--ink) / 0.06)" },
};

export function Swatch({ color }) {
  return <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} />;
}

// Opciones excluyentes en una fila (día/semana/mes, etc.).
export function SegmentedControl({ label, options, value, onChange, className = "" }) {
  return <div role="group" aria-label={label} className={`flex gap-1 rounded-lg bg-paper-raised p-1 ${className}`}>
    {options.map((option) => <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}
      className={`flex-1 whitespace-nowrap rounded-md px-2 min-h-[40px] sm:min-h-[34px] text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${value === option.id ? "bg-paper text-ink shadow-card" : "text-ink-soft hover:text-ink"}`}>{option.name}</button>)}
  </div>;
}

// Anterior / siguiente. No se avanza más allá del periodo actual.
export function PeriodNav({ label, offset, onChange }) {
  return <div className="flex items-center justify-between gap-2">
    <IconButton label="Periodo anterior" onClick={() => onChange(offset - 1)}><ChevronLeft size={18} aria-hidden="true" /></IconButton>
    <p aria-live="polite" className="text-sm font-medium text-center">{label}</p>
    <IconButton label="Periodo siguiente" disabled={offset >= 0} className="disabled:opacity-30 disabled:pointer-events-none" onClick={() => onChange(offset + 1)}><ChevronRight size={18} aria-hidden="true" /></IconButton>
  </div>;
}

export function Legend({ items }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">{items.map((item) => <li key={item.name} className="inline-flex items-center gap-1.5"><Swatch color={item.color} />{item.name}</li>)}</ul>;
}

// Los números completos quedan a un toque: el gráfico va primero.
export function Disclosure({ label, openLabel = label, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="mt-3 border-t border-line pt-1">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-lg px-2 min-h-[44px] text-left text-sm font-medium text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
      {open ? openLabel : label}<ChevronDown size={18} aria-hidden="true" className={`shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
    <div id={id} hidden={!open}>{open ? <div className="tab-panel pt-2">{children}</div> : null}</div>
  </div>;
}

export function SetupState({ title, text, onClick }) {
  return <div className="py-3"><p className="font-medium">{title}</p><p className="text-sm text-ink-soft mt-2">{text}</p><Button className="mt-4" size="sm" onClick={onClick}>Completar datos</Button></div>;
}

export function Empty({ text }) { return <p className="text-ink-soft text-sm py-4">{text}</p>; }
