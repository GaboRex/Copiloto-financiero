import React, { useState } from "react";
import { BudgetsPanel } from "../components/budgets/BudgetsPanel.jsx";
import { SavingsPlans } from "../components/plans/SavingsPlans.jsx";
import { useSearchParams } from "react-router-dom";
import { CalendarRange, Landmark, PiggyBank, Plus } from "lucide-react";
import { baseCurrency, isDollarAccount } from "../services/financial/currency.js";
import { isSpendingAccount } from "../services/financial/ledger.js";
import { useFinanceState, useFinanceDispatch } from "../context/FinanceContext.jsx";
import { Card, Button, Modal, Field, Input } from "../components/ui/primitives.jsx";
import { DebtCard } from "../components/finance/cards.jsx";
import { compareExtraPayment } from "../services/financial/debts.js";
import { getTotalDebtInstallments } from "../services/financial/calculations.js";
import { fmtBs } from "../services/financial/format.js";
import { SectionGuide } from "../components/SectionGuide.jsx";

const TABS = [
  { id: "presupuestos", label: "Presupuestos", short: "Presupuestos", icon: CalendarRange },
  { id: "ahorro", label: "Planes de ahorro", short: "Ahorro", icon: PiggyBank },
  { id: "deudas", label: "Deudas", short: "Deudas", icon: Landmark },
];
// Links de versiones anteriores: objetivos y fondo de emergencia ahora son planes de ahorro.
const OLD_TABS = { objetivos: "ahorro", emergencia: "ahorro" };

function currencyLabel(currency) {
  return currency === "USD" ? "USD" : "Bs";
}

export default function Planes() {
  const [params, setParams] = useSearchParams();
  // Presupuestos primero: es lo que más se usa en el día a día.
  const requested = params.get("tab") || (params.get("nuevo") ? "ahorro" : "presupuestos");
  const initial = OLD_TABS[requested] || requested;
  const [tab, setTab] = useState(TABS.some((t) => t.id === initial) ? initial : "presupuestos");
  const index = TABS.findIndex((t) => t.id === tab);

  // La pestaña queda en la URL (sin apilar historial) para volver al mismo lugar.
  function choose(id) {
    if (id === tab) return;
    setTab(id);
    setParams({ tab: id }, { replace: true });
  }
  // Flechas izquierda/derecha entre pestañas (patrón de tablist accesible).
  function onKeyDown(event) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    choose(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-semibold">Planes</h1>
      {/* Control segmentado: las pestañas caben siempre (sin scroll lateral) y un
          indicador se desliza bajo la activa. */}
      <div role="tablist" aria-label="Secciones de planes" onKeyDown={onKeyDown}
        className="relative grid grid-cols-3 rounded-xl bg-paper-raised p-1 sm:max-w-xl">
        <span aria-hidden="true"
          className="absolute top-1 bottom-1 left-1 rounded-lg bg-paper shadow-sm ring-1 ring-line/60 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)]"
          style={{ width: "calc((100% - 0.5rem) / 3)", transform: `translateX(${index * 100}%)` }} />
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} id={`tab-${t.id}`} type="button" role="tab" aria-selected={active} aria-controls="planes-panel"
              tabIndex={active ? 0 : -1} onClick={() => choose(t.id)}
              className={`relative z-10 flex min-h-[52px] sm:min-h-[44px] flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-lg px-1 text-xs sm:text-sm leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${active ? "text-ink font-semibold" : "text-ink-soft hover:text-ink"}`}>
              <Icon size={17} aria-hidden="true" className={active ? "text-teal" : ""} />
              <span className="truncate max-w-full"><span className="sm:hidden">{t.short}</span><span className="hidden sm:inline">{t.label}</span></span>
            </button>
          );
        })}
      </div>
      <div key={tab} id="planes-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="tab-panel">
        {tab === "presupuestos" && <BudgetsPanel />}
        {tab === "ahorro" && <SavingsPlans autoOpen={Boolean(params.get("nuevo"))} />}
        {tab === "deudas" && <Deudas />}
      </div>
      <SectionGuide section="plans" />
    </div>
  );
}

function Deudas() {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const currency = state.profile?.currency || "BOB";
  const unit = currencyLabel(currency);
  const [form, setForm] = useState({ name: "", entity: "", principal: "", balance: "", rate: "", installment: "", paymentDay: "", linkedAccountId: "" });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);
  const [simDebt, setSimDebt] = useState(null);
  const [extra, setExtra] = useState("");
  const [payDebt, setPayDebt] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  const [payAccountId, setPayAccountId] = useState("");

  // Las deudas están en la moneda principal; para pagar con dólares, primero se cambian con un traspaso.
  const payingAccounts = state.accounts.filter((account) => isSpendingAccount(account) && !isDollarAccount(account, baseCurrency(state)));
  const totalCuotas = getTotalDebtInstallments(state);
  const creditCards = state.accounts.filter((account) => account.type === "tarjeta_credito" && Number(account.balance) < 0);
  const comparacion = simDebt && extra ? compareExtraPayment(simDebt, Number(extra)) : null;

  function guardar(e) {
    e.preventDefault();
    const balance = Number(form.balance);
    const installment = Number(form.installment);
    const rate = Number(form.rate || 0);
    const paymentDay = Number(form.paymentDay || 1);
    if (!form.name.trim() || !Number.isFinite(balance) || balance <= 0 || !Number.isFinite(installment) || installment <= 0 || installment > balance || !Number.isFinite(rate) || rate < 0 || rate > 300 || paymentDay < 1 || paymentDay > 28) return;
    dispatch({
      type: editingDebt ? "UPDATE_DEBT" : "ADD_DEBT",
      payload: {
        ...(editingDebt ? { id: editingDebt.id } : {}),
        name: form.name.trim(),
        entity: form.entity,
        type: "otro",
        principal: Number(form.principal || form.balance),
        balance,
        rate,
        installment,
        frequency: "mensual",
        paymentDay,
        termMonths: null,
        remainingInstallments: null,
        linkedAccountId: form.linkedAccountId || null,
      },
    });
    setForm({ name: "", entity: "", principal: "", balance: "", rate: "", installment: "", paymentDay: "", linkedAccountId: "" });
    setEditingDebt(null);
    setModalOpen(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="text-ink-soft text-xs">Total de cuotas mensuales</div>
        <div className="font-display text-xl font-semibold">{fmtBs(totalCuotas, currency)}</div>
      </Card>

      <div className="flex justify-end">
        <Button size="sm" onClick={() => { setEditingDebt(null); setForm({ name: "", entity: "", principal: "", balance: "", rate: "", installment: "", paymentDay: "", linkedAccountId: "" }); setModalOpen(true); }}>
          <Plus size={14} /> Nueva deuda
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 stagger">
        {state.debts.map((d) => (
          <DebtCard
            key={d.id}
            debt={d}
            currency={currency}
            onDelete={() => { if (window.confirm(`Eliminar la deuda “${d.name}”? Esta acción quitará sus cuotas futuras del análisis.`)) dispatch({ type: "DELETE_DEBT", payload: d.id }); }}
            onEdit={() => { setEditingDebt(d); setForm({ name: d.name, entity: d.entity || "", principal: String(d.principal || d.balance), balance: String(d.balance), rate: String(d.rate || 0), installment: String(d.installment), paymentDay: String(d.paymentDay || 1), linkedAccountId: d.linkedAccountId || "" }); setModalOpen(true); }}
            onPay={() => {
              setPayDebt(d);
              setPayAmount("");
              setPayAccountId(payingAccounts[0]?.id || "");
            }}
            onSimulate={() => {
              setSimDebt(d);
              setExtra("");
            }}
          />
        ))}
        {creditCards.map((card) => (
          <Card key={card.id}>
            <div className="flex justify-between gap-3"><div><p className="font-medium">{card.name}</p><p className="text-xs text-ink-soft">Tarjeta administrada desde Cuentas</p></div><span className="font-semibold">{fmtBs(Math.abs(card.balance), currency)}</span></div>
            <div className="text-xs text-ink-soft mt-3">Pago mínimo: {card.minimumPayment ? fmtBs(card.minimumPayment, currency) : "falta completar"} · Día de pago: {card.paymentDay || "falta completar"}</div>
          </Card>
        ))}
      </div>

      <details className="text-ink-soft text-xs"><summary className="cursor-pointer font-medium">Cómo se estima el interés</summary><p className="mt-1">El simulador usa una aproximación mensual sobre el saldo; el resultado puede diferir del plan de pagos de tu entidad.</p></details>

      <Modal open={Boolean(payDebt)} onClose={() => setPayDebt(null)} title="Registrar pago">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-soft">Registra un pago para reducir el saldo de «{payDebt?.name || ""}».</p>
          <Field label="Cuenta desde la que pagas">
            <select
              className="w-full rounded border border-line bg-paper px-3 py-2 text-sm"
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
            >
              <option value="">Selecciona una cuenta</option>
              {payingAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Monto del pago">
            <Input type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </Field>
          <Button
            onClick={() => {
              const amount = Number(payAmount);
              if (!payDebt || !payAccountId || !Number.isFinite(amount) || amount <= 0) return;
              dispatch({ type: "PAY_DEBT", payload: { id: payDebt.id, amount, accountId: payAccountId } });
              setPayDebt(null);
            }}
          >
            Registrar pago
          </Button>
        </div>
      </Modal>

      <Modal open={modalOpen} onClose={() => { setModalOpen(false); setEditingDebt(null); }} title={editingDebt ? `Editar deuda — ${editingDebt.name}` : "Nueva deuda"}>
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <Field label="Nombre">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Entidad">
            <Input value={form.entity} onChange={(e) => setForm({ ...form, entity: e.target.value })} />
          </Field>
          {creditCards.length ? <Field label="Tarjeta vinculada (evita duplicar la deuda)"><select className="w-full rounded border border-line bg-paper-raised px-3 py-2 text-sm" value={form.linkedAccountId} onChange={(e) => setForm({ ...form, linkedAccountId: e.target.value })}><option value="">No corresponde a una tarjeta</option>{creditCards.map((card) => <option key={card.id} value={card.id}>{card.name}</option>)}</select></Field> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Saldo actual (${unit})`}>
              <Input type="number" min="0.01" step="0.01" value={form.balance} onChange={(e) => setForm({ ...form, balance: e.target.value })} required />
            </Field>
            <Field label="Tasa anual (%)">
              <Input type="number" min="0" max="300" step="0.01" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={`Cuota mensual (${unit})`}>
              <Input type="number" min="0.01" step="0.01" value={form.installment} onChange={(e) => setForm({ ...form, installment: e.target.value })} required />
            </Field>
            <Field label="Día de pago">
              <Input type="number" min="1" max="28" value={form.paymentDay} onChange={(e) => setForm({ ...form, paymentDay: e.target.value })} />
            </Field>
          </div>
          <Button type="submit" className="mt-2">{editingDebt ? "Guardar cambios" : "Guardar"}</Button>
        </form>
      </Modal>

      <Modal open={Boolean(simDebt)} onClose={() => setSimDebt(null)} title={`Simulador — ${simDebt?.name || ""}`}>
        <div className="flex flex-col gap-3">
          <Field label={`Pago adicional mensual (${unit})`}>
            <Input type="number" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </Field>
          {comparacion && (
            <div className="text-sm flex flex-col gap-1">
              <p>Hoy: {comparacion.base.months === Infinity ? "no se termina de pagar así." : `${comparacion.base.months} meses restantes.`}</p>
              <p>Con el pago adicional: {comparacion.withExtra.months === Infinity ? "sigue sin cubrirse el interés." : `${comparacion.withExtra.months} meses restantes.`}</p>
              {comparacion.monthsSaved !== null && (
                <p className="font-medium">
                  Ahorrarías {comparacion.monthsSaved} meses y aproximadamente {fmtBs(comparacion.interestSaved, currency)} en intereses.
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
