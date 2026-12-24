import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { useFinanceDispatch, useFinanceState } from "../../context/FinanceContext.jsx";
import { fmtBs, localDateString } from "../../services/financial/format.js";
import { estimateGoalCompletion, getLinkableAccounts, getSavingsPlans } from "../../services/financial/goals.js";
import { getReserveStatus } from "../../services/financial/calculations.js";
import { GoalCard } from "../finance/cards.jsx";
import { Button, Card, Field, Input, Modal, Select } from "../ui/primitives.jsx";

const unitOf = (currency) => (currency === "USD" ? "USD" : "Bs");

// Crea o edita un plan. `legacyFund` es lo anotado en el antiguo fondo de emergencia.
function PlanForm({ plan = null, legacyFund = null, onDone }) {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const currency = state.profile?.currency || "BOB";
  const unit = unitOf(currency);
  const accounts = getLinkableAccounts(state, plan?.id);
  // Lo anotado a mano se edita aparte del saldo de la cuenta asociada.
  const noted = plan ? Number(state.goals.find((goal) => goal.id === plan.id)?.current) || 0 : legacyFund?.current || 0;
  const [form, setForm] = useState({
    name: plan?.name || (legacyFund ? "Fondo de emergencia" : ""),
    target: String(plan?.target ?? (legacyFund?.target || "")),
    targetDate: plan?.targetDate || "",
    linkedAccountId: plan?.linkedAccountId || "",
    current: noted ? String(noted) : "",
  });
  const [error, setError] = useState("");
  const set = (key) => (event) => { setError(""); setForm((value) => ({ ...value, [key]: event.target.value })); };
  const account = accounts.find((item) => item.id === form.linkedAccountId);

  function submit(event) {
    event.preventDefault();
    const target = Number(form.target);
    const current = account ? noted : Number(form.current || 0);
    if (!form.name.trim()) return setError("Ponle un nombre al plan.");
    if (!(target > 0)) return setError("Escribe cuánto quieres ahorrar.");
    if (!(current >= 0)) return setError("Lo que ya tienes no puede ser negativo.");
    const payload = { name: form.name.trim(), target, targetDate: form.targetDate || null, linkedAccountId: account?.id || null, current: Math.min(target, current) };
    if (plan) dispatch({ type: "UPDATE_GOAL", payload: { id: plan.id, ...payload } });
    else dispatch({ type: legacyFund ? "CONVERT_EMERGENCY_FUND" : "ADD_GOAL", payload: { monthlyContribution: 0, ...payload } });
    onDone();
  }

  return <form onSubmit={submit} noValidate className="flex flex-col gap-3">
    <Field label="Nombre del plan"><Input value={form.name} onChange={set("name")} placeholder="Ej. Viaje a Cochabamba" required /></Field>
    <div className="grid grid-cols-2 gap-3">
      <Field label={`¿Cuánto quieres ahorrar? (${unit})`}><Input type="number" min="0.01" step="0.01" inputMode="decimal" value={form.target} onChange={set("target")} required /></Field>
      <Field label="¿Para cuándo? (opcional)"><Input type="date" min={localDateString()} value={form.targetDate} onChange={set("targetDate")} /></Field>
    </div>
    <Field label="Cuenta de Ahorros (opcional)">
      <Select value={form.linkedAccountId} onChange={set("linkedAccountId")}>
        <option value="">Sin cuenta asociada</option>
        {accounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {fmtBs(item.balance, currency)}</option>)}
      </Select>
    </Field>
    {account
      ? <p className="text-xs text-ink-soft">El avance será el saldo de “{account.name}” y subirá con cada traspaso.{noted > 0 ? ` Los ${fmtBs(noted, currency)} que anotaste a mano dejan de contar: si no están en esa cuenta, pásalos con un traspaso.` : ""}</p>
      : <>
        <p className="text-xs text-ink-soft">{accounts.length ? "Con una cuenta asociada, el avance se actualiza solo." : "Para que el avance se actualice solo, crea en Cuentas una de tipo Ahorros y asóciala aquí. Cada cuenta sirve para un plan."}</p>
        <Field label={`Ya tienes (${unit})`}><Input type="number" min="0" step="0.01" inputMode="decimal" value={form.current} onChange={set("current")} placeholder="0" /></Field>
      </>}
    {error ? <p role="alert" className="rounded-lg bg-brick/10 px-3 py-2 text-sm text-brick">{error}</p> : null}
    <Button type="submit" className="mt-2">{plan ? "Guardar cambios" : "Guardar plan"}</Button>
  </form>;
}

function Simulator({ plan, currency, onDone }) {
  const dispatch = useFinanceDispatch();
  const [monthly, setMonthly] = useState(Number(plan.monthlyContribution) > 0 ? String(plan.monthlyContribution) : "");
  const result = monthly ? estimateGoalCompletion(plan, Number(monthly)) : null;
  return <div className="flex flex-col gap-3">
    <Field label={`¿Qué pasa si ahorro (${unitOf(currency)}/mes)?`}><Input type="number" min="0" step="0.01" value={monthly} onChange={(event) => setMonthly(event.target.value)} /></Field>
    {result ? <p className="text-sm">{result.months == null ? "Con ese aporte nunca llegarías a la meta." : `Llegarías en ${result.months} ${result.months === 1 ? "mes" : "meses"} (${result.date.toLocaleDateString("es-BO", { month: "long", year: "numeric" })}).`}</p> : null}
    <Button variant="secondary" onClick={() => {
      const monthlyContribution = Number(monthly);
      if (!Number.isFinite(monthlyContribution) || monthlyContribution < 0) return;
      dispatch({ type: "UPDATE_GOAL", payload: { id: plan.id, monthlyContribution } });
      onDone();
    }}>Usar como mi aporte mensual</Button>
    <p className="text-xs text-ink-soft">El aporte mensual se reserva dentro de tu dinero comprometido.</p>
  </div>;
}

function ContributionForm({ plan, onDone }) {
  const dispatch = useFinanceDispatch();
  const [amount, setAmount] = useState("");
  return <form className="flex flex-col gap-3" onSubmit={(event) => {
    event.preventDefault();
    if (!(Number(amount) > 0)) return;
    dispatch({ type: "ADD_TO_GOAL", payload: { id: plan.id, amount: Number(amount) } });
    onDone();
  }}>
    <p className="text-sm text-ink-soft">Anota un ahorro para «{plan.name}». No mueve dinero entre tus cuentas.</p>
    <Field label="Monto del aporte"><Input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
    <Button type="submit">Registrar aporte</Button>
  </form>;
}

export function SavingsPlans({ autoOpen = false }) {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const navigate = useNavigate();
  const currency = state.profile?.currency || "BOB";
  const plans = getSavingsPlans(state);
  // El fondo de emergencia ya no existe aparte: si había dinero anotado, se muestra como un
  // plan al que le falta la meta, para no perderlo.
  const legacyCurrent = Math.max(0, Number(state.emergencyFund?.current) || 0);
  const legacyFund = legacyCurrent > 0 ? { current: legacyCurrent, target: Math.max(getReserveStatus(state).target, legacyCurrent) } : null;
  const [dialog, setDialog] = useState(autoOpen ? { type: "new" } : null);
  const close = () => setDialog(null);
  const plan = dialog?.id ? plans.find((item) => item.id === dialog.id) : null;
  const titles = { new: "Nuevo plan de ahorro", legacy: "Completar plan", edit: `Editar ${plan?.name || "plan"}`, add: "Registrar aporte", simulate: `Simulador — ${plan?.name || ""}` };

  return <div className="flex flex-col gap-4">
    <div className="flex justify-end"><Button size="sm" onClick={() => setDialog({ type: "new" })}><Plus size={14} /> Nuevo plan de ahorro</Button></div>
    <div className="grid sm:grid-cols-2 gap-4 stagger">
      {legacyFund ? <Card className="!p-4">
        <p className="font-medium text-sm">Fondo de emergencia</p>
        <p className="mt-1 font-display text-xl font-semibold text-teal">{fmtBs(legacyFund.current, currency)}</p>
        <p className="mt-1 text-xs text-ink-soft">Ahora es un plan de ahorro. Ponle una meta para seguir su avance.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setDialog({ type: "legacy" })}>Completar plan</Button>
          <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`¿Quitar el fondo de emergencia? Se borrarán los ${fmtBs(legacyFund.current, currency)} que anotaste. Los saldos de tus cuentas no cambian.`)) dispatch({ type: "SET_EMERGENCY_FUND", payload: { current: 0 } }); }}>Quitar</Button>
        </div>
      </Card> : null}
      {plans.map((item) => <GoalCard key={item.id} goal={item} currency={currency}
        onEdit={() => setDialog({ type: "edit", id: item.id })}
        onDelete={() => { if (window.confirm(`¿Eliminar el plan “${item.name}”? ${item.account ? `El dinero sigue en “${item.account.name}”.` : "Los saldos de tus cuentas no cambian."}`)) dispatch({ type: "DELETE_GOAL", payload: item.id }); }}
        onAdd={() => (item.account ? navigate(`/movimientos?nuevo=traspaso&hacia=${encodeURIComponent(item.account.id)}`) : setDialog({ type: "add", id: item.id }))}
        onOpen={() => setDialog({ type: "simulate", id: item.id })} />)}
      {!plans.length && !legacyFund ? <p className="text-ink-soft text-sm">Aún no tienes planes de ahorro. Crea el primero.</p> : null}
    </div>
    <Modal open={Boolean(dialog)} onClose={close} title={titles[dialog?.type] || ""}>
      {dialog?.type === "new" ? <PlanForm onDone={close} /> : null}
      {dialog?.type === "legacy" && legacyFund ? <PlanForm legacyFund={legacyFund} onDone={close} /> : null}
      {dialog?.type === "edit" && plan ? <PlanForm key={plan.id} plan={plan} onDone={close} /> : null}
      {dialog?.type === "add" && plan ? <ContributionForm plan={plan} onDone={close} /> : null}
      {dialog?.type === "simulate" && plan ? <Simulator plan={plan} currency={currency} onDone={close} /> : null}
    </Modal>
  </div>;
}
