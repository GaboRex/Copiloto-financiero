import React, { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, CircleHelp, OctagonAlert, TriangleAlert } from "lucide-react";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { Button, Field, Input } from "../ui/primitives.jsx";
import { evaluatePurchase } from "../../services/financial/purchaseAdvisor.js";
import { fmtBs } from "../../services/financial/format.js";

const VERDICTS = {
  si: { icon: CheckCircle2, tone: "bg-teal/10 border-teal/40 text-teal" },
  precaucion: { icon: TriangleAlert, tone: "bg-ochre/10 border-ochre/50 text-ochre-ink" },
  incomplete: { icon: CircleHelp, tone: "bg-paper-raised border-line text-ink-soft" },
  no: { icon: OctagonAlert, tone: "bg-brick/10 border-brick/40 text-brick" },
};

// "¿Puedo comprarlo?": formulario y veredicto, pensado para abrirse en un modal.
export function PurchaseCheck({ onNavigate }) {
  const state = useFinanceState();
  const currency = state.profile.currency;
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [result, setResult] = useState(null);

  function evaluate(event) {
    event.preventDefault();
    const value = Number(price);
    if (Number.isFinite(value) && value > 0) setResult(evaluatePurchase(state, value));
  }

  const verdict = VERDICTS[result?.verdict] || VERDICTS.no;
  const VerdictIcon = verdict.icon;

  return <div className="flex flex-col gap-4">
    <p className="text-sm text-ink-soft">Revisamos tu dinero disponible, compromisos, deudas, reserva y objetivos antes de responder.</p>
    <form onSubmit={evaluate} className="grid min-[360px]:grid-cols-[minmax(0,1fr)_8.5rem] gap-3 items-end">
      <Field label="¿Qué quieres comprar?"><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Laptop" /></Field>
      <Field label={`Precio (${currency === "USD" ? "USD" : "Bs"})`}><Input type="number" min="0.01" step="0.01" value={price} onChange={(event) => { setPrice(event.target.value); setResult(null); }} required /></Field>
      <Button type="submit" className="min-[360px]:col-span-2">Evaluar compra</Button>
    </form>

    {/* La región de aviso existe siempre: así el lector de pantalla anuncia el veredicto. */}
    <div role="status" className="empty:hidden">
      {result ? <div className={`animate-fade-in-up flex gap-3 rounded-lg border p-4 ${verdict.tone}`}>
        <VerdictIcon size={22} aria-hidden="true" className="shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="font-display font-semibold text-base">{result.label}</p>
          <p className="text-sm mt-1 text-ink">{result.explanation}</p>
          {name ? <p className="text-xs mt-2 text-ink-soft">{name} · {fmtBs(result.price, currency)}</p> : null}
        </div>
      </div> : null}
    </div>
    {result ? <div className="flex flex-col gap-4 animate-fade-in-up">
      <div className="grid sm:grid-cols-2 gap-3">
        <section className="rounded-lg border border-line p-4">
          <h3 className="font-display font-semibold text-sm mb-1">Impacto inmediato</h3>
          <Row label="Disponible antes" value={result.availableBefore} currency={currency} />
          <Row label="Disponible después" value={result.availableAfter} currency={currency} />
          <Row label="Compromisos próximos" value={result.commitments} currency={currency} />
          <p className={`text-xs mt-2 font-medium ${result.commitmentsCovered ? "text-teal" : "text-brick"}`}>{result.commitmentsCovered ? "Tus compromisos quedan cubiertos" : "Quedarían compromisos sin cubrir"}</p>
        </section>
        <section className="rounded-lg border border-line p-4">
          <h3 className="font-display font-semibold text-sm mb-1">Reserva</h3>
          <Row label="Fondo actual" value={result.reserveBefore} currency={currency} />
          <Row label="Tras la compra" value={result.reserveAfter} currency={currency} />
          <Row label="Reserva mínima" value={result.reserveTarget} currency={currency} />
          <p className="text-xs mt-2 text-ink-soft">Meses cubiertos: <strong className="text-ink">{result.reserveMonthsAfter == null ? "sin datos" : result.reserveMonthsAfter.toFixed(1)}</strong></p>
          {result.goalDelayed ? <p className="text-xs text-brick mt-1">Podría retrasarse: {result.goalDelayed}</p> : null}
        </section>
      </div>

      <details className="rounded-lg bg-paper-raised/70 p-4 text-sm">
        <summary className="cursor-pointer font-medium">Supuestos y calidad de datos</summary>
        <p className="mt-2">Proyección a 30 días después de la compra: <strong>{result.projectedAfter == null ? "No disponible" : fmtBs(result.projectedAfter, currency)}</strong></p>
        <p className="mt-1">Deuda registrada: <strong>{fmtBs(result.debtBalance, currency)}</strong> · Calidad de datos: <strong>{result.dataQuality}</strong></p>
        <ul className="list-disc pl-5 text-ink-soft mt-2">{result.assumptions.map((item) => <li key={item}>{item}</li>)}</ul>
        {result.missing.length ? <div className="mt-3">
          <p className="font-medium">Datos que faltan</p>
          <ul className="list-disc pl-5 text-ink-soft mt-1">{result.missing.map((item) => <li key={item}>{item}</li>)}</ul>
          <div className="flex gap-4 mt-2">
            <Link to="/analisis?config=health" onClick={onNavigate} className="text-ochre-ink underline">Configurar análisis</Link>
            <Link to="/cuentas" onClick={onNavigate} className="text-ochre-ink underline">Completar cuentas</Link>
          </div>
        </div> : null}
      </details>
    </div> : null}
  </div>;
}

function Row({ label, value, currency }) {
  return <div className="flex justify-between leader-dotted py-1.5 text-sm"><span className="text-ink-soft">{label}</span><strong className="tabular-nums">{fmtBs(value, currency)}</strong></div>;
}
