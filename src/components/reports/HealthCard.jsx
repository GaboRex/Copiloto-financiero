import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { calculateFinancialHealth } from "../../services/financial/calculations.js";
import { FinancialScoreGauge } from "../finance/FinancialScoreGauge.jsx";
import { Button, Card, ProgressBar } from "../ui/primitives.jsx";
import { SetupState } from "./chartParts.jsx";

const LABELS = { flujoCaja: "Lo que te sobra al mes", reserva: "Ahorro de respaldo", endeudamiento: "Peso de tus deudas", planificacion: "Planificación" };
const barColor = (score) => `rgb(var(--${score >= 70 ? "teal" : score >= 40 ? "ochre" : "brick"}))`;

// Puntaje y sus cuatro partes. Se abre en la más baja, que es donde más se puede mejorar.
export function HealthCard({ onSetup }) {
  const health = calculateFinancialHealth(useFinanceState());
  const parts = health.available ? Object.entries(health.breakdown) : [];
  const lowest = [...parts].sort((a, b) => a[1].score - b[1].score)[0]?.[0];
  const [open, setOpen] = useState(undefined);
  const current = open === undefined ? lowest : open;
  if (!health.available) return <Card title="Salud financiera"><SetupState title="Puntaje no disponible" text={`Falta: ${health.missing.join(", ")}.`} onClick={onSetup} /></Card>;
  return <Card title="Salud financiera">
    <FinancialScoreGauge score={health.score} />
    <p className="mt-3 text-sm text-ink-soft">{health.resumen}</p>
    <ul className="mt-3">{parts.map(([key, item]) => <li key={key} className="border-t border-line">
      <button type="button" aria-expanded={current === key} onClick={() => setOpen(current === key ? null : key)} className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[minmax(0,1fr)_5rem_auto] items-center gap-3 rounded-lg px-2 min-h-[48px] text-left text-sm hover:bg-paper-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <span>{LABELS[key]}</span><ProgressBar value={item.score} color={barColor(item.score)} label={`${LABELS[key]}: ${item.score} de 100`} />
        <ChevronDown size={16} aria-hidden="true" className={`text-ink-soft motion-safe:transition-transform motion-safe:duration-200 ${current === key ? "rotate-180" : ""}`} />
      </button>
      {current === key ? <div className="tab-panel pb-3 text-sm"><p>{item.reason}</p><p className="mt-1 text-ink-soft">{item.action}</p><p className="mt-1 text-xs text-ink-soft">{item.score} de 100 · cuenta {Math.round(item.weight * 100)}% del puntaje</p></div> : null}
    </li>)}</ul>
    <Button className="mt-3" size="sm" variant="secondary" onClick={onSetup}>Editar criterios</Button>
  </Card>;
}
