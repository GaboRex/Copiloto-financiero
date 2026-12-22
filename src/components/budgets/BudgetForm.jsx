import React, { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { Button, Field, IconButton, Input, Select } from "../ui/primitives.jsx";
import { fmtBs } from "../../services/financial/format.js";
import { cleanLinks, MAX_ITEM_LINKS } from "../../services/financial/budgets.js";
import { isSpendingAccount } from "../../services/financial/ledger.js";

// Plantillas para no empezar de cero: solo sugieren nombres de partidas.
const TEMPLATES = [
  { name: "Viaje", items: ["Pasajes", "Alojamiento", "Comida", "Actividades"] },
  { name: "Mudanza", items: ["Transporte", "Cajas y embalaje", "Depósito", "Limpieza"] },
  { name: "Cumpleaños", items: ["Comida", "Bebidas", "Decoración", "Regalo"] },
  { name: "Regreso a clases", items: ["Útiles", "Uniformes", "Matrícula"] },
];

let draftCounter = 0;
const draftId = () => `draft-${Date.now()}-${++draftCounter}`;
const emptyItem = () => ({ id: draftId(), name: "", planned: "", note: "", links: "", isNew: true });
const textarea = "font-sans text-base sm:text-sm px-3 py-2 border border-line-strong rounded bg-paper-raised text-ink placeholder:text-ink-soft focus:outline-none focus:ring-2 focus:ring-teal focus:border-teal";

function initialForm(budget) {
  if (!budget) return { name: "", startDate: "", endDate: "", note: "", accountId: "", items: [emptyItem(), emptyItem()] };
  return {
    name: budget.name,
    startDate: budget.startDate || "",
    endDate: budget.endDate || "",
    note: budget.note || "",
    accountId: budget.accountId || "",
    items: budget.items.map((item) => ({ id: item.id, name: item.name, planned: String(item.planned), note: item.note || "", links: (item.links || []).join("\n") })),
  };
}

export function BudgetForm({ budget = null, currency = "BOB", onSubmit }) {
  const state = useFinanceState();
  const accounts = state.accounts.filter(isSpendingAccount);
  const [form, setForm] = useState(() => initialForm(budget));
  // Partidas con notas abiertas; las que ya tienen notas o links empiezan abiertas.
  const [open, setOpen] = useState(() => new Set(form.items.filter((item) => item.note || item.links).map((item) => item.id)));
  const toggle = (id) => setOpen((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const [error, setError] = useState("");
  const editing = Boolean(budget);
  const total = form.items.reduce((sum, item) => sum + (Number(item.planned) || 0), 0);

  function updateItem(id, changes) {
    setForm((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) }));
  }

  function applyTemplate(template) {
    // Nunca borra lo ya escrito: las partidas de la plantilla se suman a las que
    // tengan contenido (sin repetir nombres) y reemplazan solo las filas vacías.
    setForm((current) => {
      const kept = current.items.filter((item) => String(item.name || "").trim() || Number(item.planned) > 0 || item.note || item.links);
      const names = new Set(kept.map((item) => String(item.name).trim().toLowerCase()));
      const added = template.items.filter((name) => !names.has(name.toLowerCase())).map((name) => ({ ...emptyItem(), name }));
      return { ...current, name: current.name || template.name, items: [...kept, ...added] };
    });
  }

  function submit(event) {
    event.preventDefault();
    const items = form.items
      .filter((item) => item.name.trim())
      // Las partidas nuevas no llevan id: lo asigna el reducer.
      .map((item) => ({ ...(item.isNew ? {} : { id: item.id }), name: item.name.trim(), planned: Number(item.planned) || 0, note: item.note.trim(), links: cleanLinks(item.links) }));
    if (!form.name.trim()) { setError("Ponle un nombre al presupuesto."); return; }
    if (items.length === 0) { setError("Agrega al menos una partida con nombre."); return; }
    if (form.startDate && form.endDate && form.endDate < form.startDate) { setError("La fecha de fin no puede ser anterior a la de inicio."); return; }
    const badLinks = form.items.find((item) => item.name.trim() && item.links.trim() && cleanLinks(item.links).length < item.links.trim().split(/\s+/).length);
    if (badLinks) { setError(`Revisa los links de «${badLinks.name.trim()}»: deben ser direcciones web (máximo ${MAX_ITEM_LINKS}).`); return; }
    onSubmit({ name: form.name.trim(), startDate: form.startDate || null, endDate: form.endDate || null, note: form.note.trim(), accountId: form.accountId || null, items });
  }

  return <form onSubmit={submit} className="flex flex-col gap-4">
    {!editing ? <div>
      <p className="text-xs text-ink-soft mb-2">Empieza con una plantilla</p>
      <div className="flex flex-wrap gap-2">
        {TEMPLATES.map((template) => <button key={template.name} type="button" onClick={() => applyTemplate(template)}
          className="rounded-full border border-line px-3.5 min-h-[44px] sm:min-h-[36px] text-sm hover:bg-paper-raised hover:border-line-strong/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
          {template.name}
        </button>)}
      </div>
    </div> : null}

    <Field label="Nombre"><Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="Ej. Viaje a Cochabamba" required /></Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Desde (opcional)"><Input type="date" value={form.startDate} onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))} /></Field>
      <Field label="Hasta (opcional)"><Input type="date" value={form.endDate} min={form.startDate || undefined} onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))} /></Field>
    </div>

    {accounts.length ? <Field label="¿De qué cuenta saldrá el dinero? (opcional)">
      <Select value={form.accountId} onChange={(event) => setForm((current) => ({ ...current, accountId: event.target.value }))}>
        <option value="">Sin cuenta fija</option>
        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {fmtBs(account.balance, currency)}</option>)}
      </Select>
    </Field> : null}

    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs text-ink-soft mb-1">Partidas</legend>
      {form.items.map((item, index) => <div key={item.id} className="flex flex-col gap-1.5 animate-fade-in">
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem_auto] gap-2 items-center">
        <Input aria-label={`Nombre de la partida ${index + 1}`} value={item.name} onChange={(event) => updateItem(item.id, { name: event.target.value })} placeholder="Ej. Hotel" />
        <Input aria-label={`Monto planificado de la partida ${index + 1}`} type="number" min="0" step="0.01" value={item.planned} onChange={(event) => updateItem(item.id, { planned: event.target.value })} placeholder="0" className="min-w-0" />
        <IconButton tone="danger" label={`Quitar partida ${item.name || index + 1}`} disabled={form.items.length === 1} onClick={() => setForm((current) => ({ ...current, items: current.items.filter((row) => row.id !== item.id) }))}>
          <Trash2 size={16} aria-hidden="true" />
        </IconButton>
        </div>
        <button type="button" aria-expanded={open.has(item.id)} onClick={() => toggle(item.id)}
          className="self-start inline-flex items-center gap-1 rounded px-1 -ml-1 min-h-[32px] text-xs text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
          <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open.has(item.id) ? "rotate-180" : ""}`} />
          Notas y links{item.note || item.links ? " ·" : ""}{item.links.trim() ? ` ${item.links.trim().split(/\s+/).length} link${item.links.trim().split(/\s+/).length > 1 ? "s" : ""}` : item.note ? " con nota" : ""}
        </button>
        {open.has(item.id) ? <div className="grid gap-2 rounded-lg bg-paper-raised/60 p-2.5 animate-fade-in">
          <textarea aria-label={`Notas de ${item.name || `la partida ${index + 1}`}`} rows={2} maxLength={1000} className={textarea} value={item.note} onChange={(event) => updateItem(item.id, { note: event.target.value })} placeholder="Ej. Check-in desde las 14:00, llevar DNI" />
          <textarea aria-label={`Links de ${item.name || `la partida ${index + 1}`}`} rows={2} className={textarea} value={item.links} onChange={(event) => updateItem(item.id, { links: event.target.value })} placeholder="Pega uno o más links, uno por renglón" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </div> : null}
      </div>)}
      <button type="button" onClick={() => setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))}
        className="self-start inline-flex items-center gap-1.5 rounded px-2 min-h-[40px] text-sm text-teal font-medium hover:bg-teal/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <Plus size={16} aria-hidden="true" />Agregar partida
      </button>
    </fieldset>

    <div className="flex items-center justify-between rounded-lg bg-paper-raised px-4 py-3">
      <span className="text-sm text-ink-soft">Total planificado</span>
      <span className="font-display text-lg font-semibold tabular-nums">{fmtBs(total, currency)}</span>
    </div>

    {editing ? <p className="text-xs text-ink-soft">Si quitas una partida, sus gastos siguen dentro del presupuesto como «Sin partida».</p> : null}
    {error ? <p role="alert" className="rounded-lg bg-brick/10 p-3 text-sm text-brick">{error}</p> : null}
    <Button type="submit">{editing ? "Guardar cambios" : "Crear presupuesto"}</Button>
  </form>;
}
