import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFinanceDispatch, useFinanceState } from "../../context/FinanceContext.jsx";
import { CATEGORY_NAME_MAX, categoryUsage, normalizeCategoryName } from "../../services/financial/categories.js";
import { Button, Card, IconButton, Input } from "../ui/primitives.jsx";

const TABS = [
  { id: "gasto", label: "Gastos" },
  { id: "ingreso", label: "Ingresos" },
];

// Crear y eliminar categorías de ingreso y gasto. Una categoría con movimientos
// o recurrentes no se puede eliminar: primero hay que reasignarlos.
export function CategoriesManager() {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const [type, setType] = useState("gasto");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const list = state.categories.filter((category) => category.type === type && !category.system);

  function add(event) {
    event.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (!clean) return;
    if (state.categories.some((category) => category.type === type && normalizeCategoryName(category.name) === normalizeCategoryName(clean))) {
      setNotice(`Ya existe una categoría “${clean}”.`);
      return;
    }
    dispatch({ type: "ADD_CATEGORY", payload: { name: clean, type } });
    setName("");
    setNotice("");
  }

  function remove(category) {
    const usage = categoryUsage(state, category.id);
    if (usage.total > 0) {
      const parts = [];
      if (usage.transactions) parts.push(`${usage.transactions} ${usage.transactions === 1 ? "movimiento" : "movimientos"}`);
      if (usage.recurring) parts.push(`${usage.recurring} ${usage.recurring === 1 ? "recurrente" : "recurrentes"}`);
      setNotice(`“${category.name}” no se puede eliminar porque tiene ${parts.join(" y ")}. Cámbialos de categoría primero.`);
      return;
    }
    if (!window.confirm(`¿Eliminar la categoría “${category.name}”?`)) return;
    dispatch({ type: "DELETE_CATEGORY", payload: category.id });
    setNotice("");
  }

  return (
    <Card title="Categorías">
      <p className="text-sm text-ink-soft mb-3">Adapta las categorías de ingresos y gastos a tu forma de organizarte.</p>
      <div className="grid grid-cols-2 gap-1 rounded bg-paper-raised p-1 mb-3" role="tablist" aria-label="Tipo de categoría">
        {TABS.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={type === tab.id} onClick={() => { setType(tab.id); setNotice(""); }} className={`min-h-[40px] rounded text-sm font-medium transition-colors ${type === tab.id ? "bg-paper text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}>{tab.label}</button>)}
      </div>
      <ul className="flex flex-col">
        {list.map((category) => {
          const used = categoryUsage(state, category.id).total;
          return <li key={category.id} className="flex items-center gap-3 py-1.5 border-b border-dotted border-line last:border-none">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
            <span className="flex-1 min-w-0 truncate text-sm">{category.name}</span>
            {used ? <span className="text-xs text-ink-soft tabular-nums">{used} en uso</span> : null}
            <IconButton tone="danger" label={`Eliminar categoría ${category.name}`} onClick={() => remove(category)}><Trash2 size={16} aria-hidden="true" /></IconButton>
          </li>;
        })}
        {!list.length ? <li className="text-sm text-ink-soft py-2">No tienes categorías de {type === "gasto" ? "gasto" : "ingreso"}.</li> : null}
      </ul>
      {notice ? <p role="status" className="mt-3 text-sm text-brick">{notice}</p> : null}
      <form onSubmit={add} className="mt-3 flex gap-2">
        <Input className="flex-1 min-w-0" value={name} maxLength={CATEGORY_NAME_MAX} onChange={(event) => setName(event.target.value)} placeholder={type === "gasto" ? "Nueva categoría de gasto" : "Nueva categoría de ingreso"} aria-label="Nombre de la nueva categoría" />
        <Button type="submit" variant="secondary" disabled={!name.trim()}><Plus size={14} aria-hidden="true" />Añadir</Button>
      </form>
    </Card>
  );
}
