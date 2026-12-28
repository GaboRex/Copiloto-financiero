import React, { useRef, useState } from "react";
import { useFinanceDispatch, useLedgerState } from "../../context/FinanceContext.jsx";
import { ACCOUNT_TYPES, ENABLED_ACCOUNT_TYPES } from "../../data/mockData.js";
import { useDollarRates } from "../../hooks/useDollarRates.js";
import { baseCurrency, convertAmount, isDollarAccount } from "../../services/financial/currency.js";
import { fmtBs, localDateString } from "../../services/financial/format.js";
import { isSavingsAccount, isSpendingAccount } from "../../services/financial/ledger.js";
import { fmtReading, typicalRates } from "../../services/market/dollarRates.js";
import { Button, Field, Input, Select } from "../ui/primitives.jsx";

const emptyAccount = () => ({ name: "", type: "ahorro", currency: null, balance: "", openingDate: localDateString(), creditLimit: "", statementDay: "", paymentDay: "", minimumPayment: "", rate: "" });

function initialForm(account) {
  if (!account) return emptyAccount();
  return {
    name: account.name || "",
    type: account.type || "ahorro",
    currency: account.currency || null,
    // En tarjetas se edita la deuda en positivo; en el resto el saldo conserva su signo.
    balance: String(account.type === "tarjeta_credito" ? Math.abs(Number(account.balance) || 0) : Number(account.balance) || 0),
    creditLimit: account.creditLimit ?? "",
    statementDay: account.statementDay ?? "",
    paymentDay: account.paymentDay ?? "",
    minimumPayment: account.minimumPayment ?? "",
    rate: account.rate ?? "",
  };
}

function newRequestId() {
  return globalThis.crypto?.randomUUID?.() || `account-${Date.now()}-${Math.random()}`;
}

export function AccountForm({ account = null, onSuccess, submitLabel }) {
  const state = useLedgerState();
  const dispatch = useFinanceDispatch();
  const [form, setForm] = useState(() => initialForm(account));
  const requestId = useRef(newRequestId());
  const isEditing = Boolean(account);
  const base = baseCurrency(state);
  const isCard = form.type === "tarjeta_credito";
  const isSavings = isSavingsAccount(form);
  // La moneda se elige al crear. Las tarjetas solo se llevan en la moneda principal.
  const inDollars = !isCard && isDollarAccount(form, base);
  const currency = inDollars ? "USD" : base;
  const { rates } = useDollarRates(inDollars);
  const buyRate = typicalRates(rates?.banks)?.buy ?? null;
  const converted = inDollars && Number(form.balance) > 0 ? convertAmount(Number(form.balance), "USD", base, buyRate) : null;
  const showOpeningDate = !isEditing && !isCard && !isSavings;
  const allowsNegative = isEditing && !isCard;
  // Al editar se conserva el tipo actual aunque ya no esté habilitado para cuentas nuevas.
  // Ahorros se elige solo al crear, y cuando ya hay una cuenta desde la cual traspasar.
  const canBeSavings = isEditing ? isSavingsAccount(account) : state.accounts.some(isSpendingAccount);
  const typeOptions = ACCOUNT_TYPES.filter((type) => {
    if (isEditing && isSavingsAccount(account)) return type.id === account.type;
    if (isSavingsAccount({ type: type.id })) return canBeSavings;
    return ENABLED_ACCOUNT_TYPES.includes(type.id) || type.id === account?.type;
  });

  function handleSubmit(event) {
    event.preventDefault();
    const balance = isSavings ? 0 : Number(form.balance);
    const creditLimit = Number(form.creditLimit || 0);
    const minimumPayment = Number(form.minimumPayment || 0);
    if (!form.name.trim() || !Number.isFinite(balance) || (balance < 0 && !allowsNegative)) return;
    if (isCard && ((creditLimit > 0 && creditLimit < balance) || minimumPayment < 0 || minimumPayment > balance)) return;

    const payload = {
      name: form.name.trim(), type: form.type, balance, currency,
      creditLimit: isCard ? creditLimit || null : null,
      statementDay: isCard ? Number(form.statementDay) || null : null,
      paymentDay: isCard ? Number(form.paymentDay) || null : null,
      minimumPayment: isCard ? minimumPayment || null : null,
      rate: isCard ? Number(form.rate) || null : null,
    };
    if (isEditing) {
      dispatch({ type: "UPDATE_ACCOUNT_METADATA", payload: { id: account.id, ...payload } });
      if (!isSavings) dispatch({ type: "ADJUST_ACCOUNT_BALANCE", payload: { id: account.id, balance } });
    } else {
      dispatch({ type: "CREATE_ACCOUNT", payload: { ...payload, openingDate: showOpeningDate ? form.openingDate : null, requestId: requestId.current } });
      setForm(emptyAccount());
      // En la configuración inicial el formulario sigue abierto: la próxima cuenta es otra solicitud.
      requestId.current = newRequestId();
    }
    onSuccess?.();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <Field label="Nombre"><Input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder={isSavings ? "Ej. Ahorro para emergencias" : "Ej. Cuenta de ahorro Banco Bisa"} required /></Field>
      <Field label="Tipo">
        <Select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}>
          {account?.type === "banco" ? <option value="banco">Banco (cuenta heredada)</option> : null}
          {typeOptions.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
        </Select>
      </Field>
      {base === "BOB" && !isCard && !isEditing ? <fieldset>
        <legend className="mb-1 text-xs text-ink-soft">Moneda</legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-paper-raised p-1">
          {[["BOB", "Bolivianos (Bs)"], ["USD", "Dólares (USD)"]].map(([id, label]) => <button key={id} type="button" aria-pressed={currency === id} onClick={() => setForm((current) => ({ ...current, currency: id }))}
            className={`min-h-[44px] rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${currency === id ? "bg-paper text-ink shadow-card" : "text-ink-soft hover:text-ink"}`}>{label}</button>)}
        </div>
      </fieldset> : null}
      {isSavings ? <p className="rounded-lg bg-paper-raised px-3 py-2.5 text-sm text-ink-soft">{isEditing ? "El saldo de tus ahorros cambia solo con traspasos." : "Empieza en cero."} {inDollars ? "Para sumar dólares, haz un traspaso y anota cuánto pagaste y cuánto recibiste." : "Para ahorrar, haz un traspaso desde otra de tus cuentas."} Este dinero no cuenta como disponible para gastar.</p> : <Field label={`${isCard ? "Saldo utilizado" : isEditing ? "Saldo actual" : "Saldo inicial"} (${currency === "USD" ? "USD" : "Bs"})`}>
        <Input type="number" min={allowsNegative ? undefined : "0"} step="0.01" value={form.balance} onChange={(event) => setForm((current) => ({ ...current, balance: event.target.value }))} required />
      </Field>}
      {inDollars && !isSavings ? <p className="-mt-1.5 text-xs text-ink-soft tabular-nums">{converted ? <>Hoy equivale a <strong className="text-ink">{fmtBs(converted, base)}</strong>, a {fmtBs(buyRate, base)} por dólar ({fmtReading(rates.at)}).</> : buyRate ? <>Se suma a tu total a {fmtBs(buyRate, base)} por dólar, y se actualiza cada día.</> : "Aún no tenemos la cotización. Puedes guardar la cuenta: su valor en Bs aparecerá cuando llegue."}</p> : null}
      {showOpeningDate ? <div>
        <Field label="Fecha del saldo inicial"><Input type="date" max={localDateString()} value={form.openingDate} onChange={(event) => setForm((current) => ({ ...current, openingDate: event.target.value }))} required /></Field>
        <p className="mt-1.5 text-xs text-ink-soft">Es el dinero que tenías en la cuenta ese día. Se registra como ingreso con esa fecha.</p>
      </div> : null}
      {isEditing && !isSavings ? <p className="text-xs text-ink-soft">Si cambias el saldo, se creará un ajuste visible en Movimientos para conservar el historial.</p> : null}
      {isCard ? (
        <div className="grid sm:grid-cols-2 gap-3 rounded border border-line p-3">
          <Field label="Límite de crédito"><Input type="number" min="0" step="0.01" value={form.creditLimit} onChange={(event) => setForm((current) => ({ ...current, creditLimit: event.target.value }))} /></Field>
          <Field label="Pago mínimo"><Input type="number" min="0" step="0.01" value={form.minimumPayment} onChange={(event) => setForm((current) => ({ ...current, minimumPayment: event.target.value }))} /></Field>
          <Field label="Día de corte"><Input type="number" min="1" max="31" value={form.statementDay} onChange={(event) => setForm((current) => ({ ...current, statementDay: event.target.value }))} /></Field>
          <Field label="Día de pago"><Input type="number" min="1" max="31" value={form.paymentDay} onChange={(event) => setForm((current) => ({ ...current, paymentDay: event.target.value }))} /></Field>
          <Field label="Tasa anual (%)"><Input type="number" min="0" max="300" step="0.01" value={form.rate} onChange={(event) => setForm((current) => ({ ...current, rate: event.target.value }))} /></Field>
        </div>
      ) : null}
      <Button type="submit" className="mt-1">{submitLabel || (isEditing ? "Guardar cambios" : "Guardar cuenta")}</Button>
    </form>
  );
}
