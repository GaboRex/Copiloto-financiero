import React, { useState } from "react";
import { Gauge, SlidersHorizontal } from "lucide-react";
import { useFinanceDispatch, useFinanceState } from "../../context/FinanceContext.jsx";
import { getMonthPace } from "../../services/financial/pace.js";
import { fmtBs } from "../../services/financial/format.js";
import { Button, Field, Input, Modal } from "../ui/primitives.jsx";

const LOOK = {
  con_margen: { chip: "Vas bien", tone: "text-teal bg-teal/10", bar: "bg-teal" },
  al_dia: { chip: "Al día", tone: "text-teal bg-teal/10", bar: "bg-teal" },
  adelantado: { chip: "Adelantado", tone: "text-ochre-ink bg-ochre/15", bar: "bg-ochre" },
  riesgo: { chip: "Frena un poco", tone: "text-brick bg-brick/10", bar: "bg-brick" },
  excedido: { chip: "Te pasaste", tone: "text-brick bg-brick/10", bar: "bg-brick" },
  sin_margen: { chip: "Sin margen", tone: "text-brick bg-brick/10", bar: "bg-brick" },
};

function headline(pace, currency) {
  const money = (value) => fmtBs(value, currency);
  switch (pace.status) {
    case "con_margen": return `Llevas ${money(pace.margin)} menos de lo previsto para hoy.`;
    case "al_dia": return "Vas justo a lo previsto para esta altura del mes.";
    case "adelantado": return `Vas ${money(-pace.margin)} por delante de lo previsto. Si los próximos días son tranquilos, se equilibra.`;
    case "riesgo": return `A este ritmo gastarías ${money(pace.projected)} de ${money(pace.plan)} este mes.`;
    case "excedido": return `Ya usaste lo planeado para el día a día (${money(pace.plan)}).`;
    default: return "Después de tus pagos fijos no queda margen para el día a día este mes.";
  }
}

// Ritmo del mes: en vez de un límite diario fijo, compara lo gastado con lo
// que tocaría a esta altura del mes. Un día grande se compensa con días tranquilos.
export function MonthPaceCard() {
  const state = useFinanceState();
  const [editing, setEditing] = useState(false);
  const pace = getMonthPace(state);
  if (!pace.available) return null;
  const currency = state.profile.currency;
  const look = LOOK[pace.status];
  const sourceText = pace.source === "manual" ? `Tu plan: ${fmtBs(pace.requested, currency)} al mes`
    : pace.source === "ingresos" ? "Calculado con tus ingresos menos tus pagos fijos"
    : "Calculado con tu saldo disponible";

  return <section aria-labelledby="pace-title" className="rounded-2xl border border-line bg-paper p-4 sm:p-5 shadow-card">
    <div className="flex items-center justify-between gap-3">
      <h2 id="pace-title" className="flex items-center gap-2 font-display text-lg font-semibold"><Gauge size={18} aria-hidden="true" className="text-teal" />Ritmo del mes</h2>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${look.tone}`}>{look.chip}</span>
    </div>
    <p className="mt-2 text-sm">{headline(pace, currency)}</p>

    {/* Barra: lo gastado frente al plan del mes; la marca indica lo previsto para hoy. */}
    <div className="relative mt-4 pt-5">
      <span className="absolute top-0 -translate-x-1/2 text-[10px] font-medium uppercase tracking-wide text-ink-soft" style={{ left: `${Math.min(96, Math.max(4, pace.expectedProgress * 100))}%` }}>hoy</span>
      <div className="relative h-3 rounded-full bg-paper-raised overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={pace.plan} aria-valuenow={pace.spent}
        aria-label={`Gastado ${fmtBs(pace.spent, currency)} de ${fmtBs(pace.plan, currency)}`}>
        <div className={`h-full rounded-full ${look.bar} motion-safe:transition-[width] motion-safe:duration-700`} style={{ width: `${pace.progress * 100}%` }} />
      </div>
      <span aria-hidden="true" className="absolute top-4 bottom-[-4px] w-0.5 -translate-x-1/2 rounded bg-ink/70" style={{ left: `${pace.expectedProgress * 100}%` }} />
    </div>
    <div className="mt-2 flex justify-between gap-3 text-xs text-ink-soft tabular-nums">
      <span>Gastado <strong className="text-ink">{fmtBs(pace.spent, currency)}</strong> de {fmtBs(pace.plan, currency)}</span>
      <span>Día {pace.day} de {pace.daysInMonth}</span>
    </div>

    {pace.status !== "sin_margen" && pace.status !== "excedido" ? <div className="mt-4 rounded-xl bg-paper-raised/70 px-3.5 py-3">
      <p className="text-xs text-ink-soft">Para llegar bien a fin de mes</p>
      <p className="mt-0.5 text-sm"><strong className="font-display text-xl tabular-nums">{fmtBs(pace.perDay, currency)}</strong> <span className="text-ink-soft">por día · {pace.daysLeft} {pace.daysLeft === 1 ? "día" : "días"}</span></p>
    </div> : null}

    <div className="mt-3 flex items-center justify-between gap-2">
      <p className="text-xs text-ink-soft">{sourceText}{pace.capped ? ` (ajustado a lo que tienes: ${fmtBs(pace.plan, currency)})` : ""}. No cuenta pagos fijos ni presupuestos de viaje.</p>
      <button type="button" onClick={() => setEditing(true)} className="-mr-1 shrink-0 inline-flex items-center gap-1 rounded px-2 min-h-[36px] text-xs font-medium text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <SlidersHorizontal size={13} aria-hidden="true" />Ajustar
      </button>
    </div>

    <Modal open={editing} onClose={() => setEditing(false)} title="Tu plan para el día a día">
      {editing ? <PlanForm current={pace.source === "manual" ? pace.requested : ""} suggested={pace.source === "manual" ? null : pace.plan} currency={currency} onDone={() => setEditing(false)} /> : null}
    </Modal>
  </section>;
}

function PlanForm({ current, suggested, currency, onDone }) {
  const dispatch = useFinanceDispatch();
  const [value, setValue] = useState(current === "" ? "" : String(current));
  function save(event) {
    event.preventDefault();
    const amount = Number(value);
    dispatch({ type: "SET_PROJECTION_SETTINGS", payload: { expectedVariableExpenses: amount > 0 ? Math.round(amount * 100) / 100 : null } });
    onDone();
  }
  return <form onSubmit={save} className="flex flex-col gap-4">
    <p className="text-sm text-ink-soft">¿Cuánto quieres gastar al mes en el día a día (comida, transporte, salidas, compras)? Sin contar alquiler, cuotas ni otros pagos fijos.</p>
    <Field label="Monto mensual">
      <Input type="number" min="0" step="0.01" inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} placeholder={suggested ? String(Math.round(suggested)) : "0,00"} />
    </Field>
    {suggested ? <p className="text-xs text-ink-soft">Si lo dejas vacío, lo calculo por ti: hoy serían {fmtBs(suggested, currency)}.</p> : null}
    <div className="flex flex-wrap gap-2 justify-end">
      {current !== "" ? <Button type="button" variant="ghost" onClick={() => { setValue(""); dispatch({ type: "SET_PROJECTION_SETTINGS", payload: { expectedVariableExpenses: null } }); onDone(); }}>Que lo calcule la app</Button> : null}
      <Button type="submit">Guardar</Button>
    </div>
  </form>;
}
