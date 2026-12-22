import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "../ui/primitives.jsx";

export const CHART_IN = "rgb(var(--chart-in))";
export const CHART_OUT = "rgb(var(--chart-out))";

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
