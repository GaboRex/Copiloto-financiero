import React, { useState } from "react";
import { useDollar, useFinanceDispatch, useLedgerState } from "../../context/FinanceContext.jsx";
import { baseCurrency, convertAmount, isDollarAccount } from "../../services/financial/currency.js";
import { fmtBs, localDateString } from "../../services/financial/format.js";
import { getOverdraft, isSavingsAccount } from "../../services/financial/ledger.js";
import { Button, Field, Input, Select } from "../ui/primitives.jsx";
import { CategoryIcon } from "./cards.jsx";
import { showToast } from "../DataStatus.jsx";

// Ahorros no aparece: ahí solo se mueve dinero con traspasos.
const movementAccounts = (state) => state.accounts.filter((account) => !isSavingsAccount(account));

const newId = () => `tx-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

// Categorías del tipo, las más usadas en los últimos 90 días primero.
function orderedCategories(state, type) {
  const since = Date.now() - 90 * 86400000;
  const uses = new Map();
  (state.transactions || []).forEach((transaction) => {
    if (transaction.type !== type || new Date(transaction.date).getTime() < since) return;
    uses.set(transaction.category, (uses.get(transaction.category) || 0) + 1);
  });
  return state.categories
    .filter((category) => category.type === type && !category.system)
    .map((category, index) => ({ category, index, uses: uses.get(category.id) || 0 }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .map((item) => item.category);
}

function buildInitialForm(state, type, transaction, budgetId = null, budgetItemId = null, prefill = null) {
  if (transaction) return {
    description: transaction.description || "", amount: String(transaction.amount || ""), date: localDateString(transaction.date),
    category: transaction.category || "", accountId: transaction.accountId || "", paymentMethod: transaction.paymentMethod || "", type: transaction.type,
    budgetId: transaction.budgetId || null, budgetItemId: transaction.budgetItemId || null,
  };
  // Un gasto de presupuesto sale, por defecto, de la cuenta elegida para ese presupuesto.
  const budgetAccount = (state.budgets || []).find((budget) => budget.id === budgetId)?.accountId;
  // Los montos sugeridos están en la moneda principal: se proponen con una cuenta en esa moneda.
  const everyAccount = movementAccounts(state);
  const accounts = prefill?.amount != null ? everyAccount.filter((account) => !isDollarAccount(account, baseCurrency(state))) : everyAccount;
  const base = { description: "", amount: "", date: localDateString(), category: "", accountId: (accounts.some((account) => account.id === budgetAccount) && budgetAccount) || accounts[0]?.id || "", paymentMethod: "", type, budgetId, budgetItemId, recurringId: null };
  if (!prefill) return base;
  // Valores sugeridos (p. ej. desde un recordatorio): solo se usan si son válidos.
  const validAccount = accounts.some((account) => account.id === prefill.accountId);
  const validCategory = state.categories.some((category) => category.id === prefill.category && category.type === type);
  return {
    ...base,
    description: prefill.description ?? base.description,
    amount: prefill.amount != null ? String(prefill.amount) : base.amount,
    category: validCategory ? prefill.category : base.category,
    accountId: validAccount ? prefill.accountId : base.accountId,
    recurringId: prefill.recurringId || null,
  };
}

// Presupuestos elegibles: los no cerrados, más el que ya tenga el movimiento.
function BudgetSelect({ budgets, value, onChange }) {
  return <Field label="Presupuesto (opcional)">
    <Select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Ninguno</option>
      {budgets.map((budget) => <optgroup key={budget.id} label={budget.name}>
        {budget.items.map((item) => <option key={item.id} value={`${budget.id}::${item.id}`}>{item.name}</option>)}
        <option value={`${budget.id}::`}>Sin partida</option>
      </optgroup>)}
    </Select>
  </Field>;
}

export function TransactionForm({ initialType = "gasto", lockType = false, transaction = null, onSuccess, submitLabel, initialBudgetId = null, initialBudgetItemId = null, prefill = null }) {
  const state = useLedgerState();
  const dollar = useDollar();
  const dispatch = useFinanceDispatch();
  const [form, setForm] = useState(() => buildInitialForm(state, initialType, transaction, initialBudgetId, initialBudgetItemId, prefill));
  const editing = Boolean(transaction);
  const accounts = movementAccounts(state);
  const main = baseCurrency(state);
  const currency = isDollarAccount(accounts.find((account) => account.id === form.accountId), main) ? "USD" : main;
  const typedAmount = Number(String(form.amount).replace(",", "."));
  const sameAccount = editing && transaction.accountId === form.accountId && transaction.baseAmount > 0;
  const equivalent = currency !== main && typedAmount > 0 ? convertAmount(typedAmount, "USD", main, sameAccount ? transaction.baseAmount / transaction.amount : dollar.rate) : null;
  const [error, setError] = useState("");
  const availableCategories = orderedCategories(state, form.type);
  const selectableBudgets = (state.budgets || []).filter((budget) => budget.status !== "closed" || budget.id === form.budgetId);
  const budgetValue = form.budgetId ? `${form.budgetId}::${form.budgetItemId || ""}` : "";
  function changeBudget(value) {
    const [budgetId, budgetItemId] = value ? value.split("::") : [null, null];
    const budgetAccount = (state.budgets || []).find((budget) => budget.id === budgetId)?.accountId;
    const useAccount = !editing && accounts.some((account) => account.id === budgetAccount);
    setForm((current) => ({ ...current, budgetId: budgetId || null, budgetItemId: budgetItemId || null, ...(useAccount ? { accountId: budgetAccount } : {}) }));
  }

  function changeType(type) {
    setError("");
    setForm((current) => ({ ...current, type, category: "" }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const movementAmount = Number(String(form.amount).replace(",", "."));
    const category = state.categories.find((item) => item.id === form.category);
    if (!Number.isFinite(movementAmount) || movementAmount <= 0) return setError(`Escribe el monto en ${currencyLabel}.`);
    if (!category) return setError("Elige una categoría.");
    if (!form.accountId) return setError("Elige la cuenta.");
    if (!form.date) return setError("Elige la fecha.");
    setError("");
    const overdraft = getOverdraft(state.accounts, { type: form.type, accountId: form.accountId, amount: movementAmount }, transaction);
    if (overdraft) {
      const money = (value) => fmtBs(value, currency);
      if (!window.confirm(`“${overdraft.account.name}” tiene ${money(overdraft.current)}. Si guardas este movimiento, su saldo quedará en negativo: ${money(overdraft.after)}. ¿Guardar de todas formas?`)) return;
    }
    // Sin descripción, el movimiento se llama como su categoría.
    const description = form.description.trim() || category.name;
    if (editing) {
      dispatch({ type: "UPDATE_TRANSACTION", payload: { id: transaction.id, ...form, description, amount: movementAmount } });
    } else {
      const id = newId();
      dispatch({ type: "ADD_TRANSACTION", payload: { ...form, id, description, amount: movementAmount, recurringId: form.recurringId || null } });
      showToast({
        text: `${form.type === "ingreso" ? "Ingreso" : "Gasto"} de ${fmtBs(movementAmount, currency)} en ${category.name} guardado`,
        actionLabel: "Deshacer",
        onAction: () => dispatch({ type: "DELETE_TRANSACTION", payload: id }),
      });
      setForm(buildInitialForm(state, form.type, null, initialBudgetId, initialBudgetItemId));
    }
    onSuccess?.(form.type);
  }

  const currencyLabel = currency === "USD" ? "USD" : "Bs";
  if (accounts.length === 0) return <div className="rounded border border-dashed border-line bg-paper-raised p-4 text-sm text-ink-soft">Añade una cuenta antes de registrar un movimiento.</div>;

  const typeButton = (type, label) => <button type="button" aria-pressed={form.type === type} onClick={() => changeType(type)}
    className={`min-h-[44px] rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${form.type === type ? "bg-paper text-ink shadow-card" : "text-ink-soft hover:text-ink"}`}>{label}</button>;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {!lockType ? <div className="grid grid-cols-2 gap-1 rounded-lg bg-paper-raised p-1" role="group" aria-label="Tipo de movimiento">{typeButton("gasto", "Gasto")}{typeButton("ingreso", "Ingreso")}</div> : null}
      <Field label={`Monto (${currencyLabel})`}>
        <Input data-autofocus type="text" inputMode="decimal" autoComplete="off" value={form.amount} placeholder="0,00"
          onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value.replace(/[^\d.,]/g, "") }))}
          className="font-display !text-3xl font-semibold tabular-nums !min-h-[56px]" />
        {equivalent ? <span className="text-xs text-ink-soft tabular-nums">Equivale a {fmtBs(equivalent, main)}, y así suma en tus totales.</span> : null}
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-xs text-ink-soft">Categoría</legend>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {availableCategories.map((category) => {
            const selected = form.category === category.id;
            return <button key={category.id} type="button" aria-pressed={selected} onClick={() => { setError(""); setForm((current) => ({ ...current, category: category.id })); }}
              className={`flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-xs leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${selected ? "border-teal bg-teal/10 font-semibold text-ink" : "border-line text-ink-soft hover:border-line-strong hover:text-ink"}`}>
              <CategoryIcon category={category} type={form.type} size={15} />
              <span className="w-full truncate text-center">{category.name}</span>
            </button>;
          })}
        </div>
      </fieldset>
      <Field label="Descripción (opcional)"><Input value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder={form.type === "ingreso" ? "Ej. Sueldo de diciembre" : "Ej. Almuerzo con amigos"} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fecha"><Input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} /></Field>
        <Field label="Cuenta"><Select value={form.accountId} onChange={(event) => setForm((current) => ({ ...current, accountId: event.target.value }))}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Select></Field>
      </div>
      {form.type === "gasto" && selectableBudgets.length ? <BudgetSelect budgets={selectableBudgets} value={budgetValue} onChange={changeBudget} /> : null}
      {error ? <p role="alert" className="rounded-lg bg-brick/10 px-3 py-2 text-sm text-brick">{error}</p> : null}
      <Button type="submit">{submitLabel || (editing ? "Guardar cambios" : form.type === "ingreso" ? "Guardar ingreso" : "Guardar gasto")}</Button>
    </form>
  );
}
