import React, { useState } from "react";
import { useFinanceDispatch, useFinanceState } from "../../context/FinanceContext.jsx";
import { ANALYSIS_CARDS } from "../../services/financial/analysisCards.js";
import { Button } from "../ui/primitives.jsx";

// Elige qué tarjetas de Análisis mostrar. Se guarda todo junto al confirmar.
export function AnalysisCardsForm({ onSuccess }) {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const [hidden, setHidden] = useState(() => new Set(state.hiddenAnalysisCards));

  function toggle(id) {
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function submit(event) {
    event.preventDefault();
    dispatch({ type: "SET_HIDDEN_ANALYSIS_CARDS", payload: [...hidden] });
    onSuccess();
  }

  return <form onSubmit={submit} className="flex flex-col gap-3">
    <p className="text-sm text-ink-soft">Deja activado lo que te sirve. Ocultar algo no borra tus datos y puedes volver a mostrarlo cuando quieras.</p>
    <ul className="flex flex-col gap-1">
      {ANALYSIS_CARDS.map((card) => <li key={card.id}>
        <label className="flex items-center justify-between gap-3 rounded px-1 py-2 cursor-pointer hover:bg-paper-raised/60">
          <span><span className="block text-sm">{card.name}</span><span className="block text-xs text-ink-soft">{card.hint}</span></span>
          <input type="checkbox" role="switch" checked={!hidden.has(card.id)} onChange={() => toggle(card.id)} className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong/60 transition-colors checked:bg-teal relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2" />
        </label>
      </li>)}
    </ul>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
      <Button variant="ghost" size="sm" disabled={hidden.size === 0} onClick={() => setHidden(new Set())}>Mostrar todo</Button>
      <Button type="submit">Guardar</Button>
    </div>
  </form>;
}
