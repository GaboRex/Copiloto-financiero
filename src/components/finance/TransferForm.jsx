import React, { useMemo, useState } from "react";
import { ArrowDown, Plus, X } from "lucide-react";
import { useDollar, useFinanceDispatch, useLedgerState } from "../../context/FinanceContext.jsx";
import { baseCurrency, convertAmount, isDollarAccount } from "../../services/financial/currency.js";
import { fmtBs, localDateString } from "../../services/financial/format.js";
import { isAssetAccount, isCreditCard, isSavingsAccount } from "../../services/financial/ledger.js";
import { Button, Field, IconButton, Input, Select } from "../ui/primitives.jsx";

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
let rowSeed = 0;
const newRow = (toAccountId = "", amount = "") => ({ key: `row-${++rowSeed}`, toAccountId, amount, received: null });

// Traspaso entre cuentas propias: de una cuenta a una o varias (p. ej. repartir el salario).
// Pasar dinero entre tus cuentas no es ingreso ni gasto: solo cambia dónde está.
export function TransferForm({ onSuccess, initialFromAccountId = null, initialToAccountId = null }) {
  const state = useLedgerState();
  const dollar = useDollar();
  const dispatch = useFinanceDispatch();
  const main = baseCurrency(state);
  const currencyOf = (account) => (isDollarAccount(account, main) ? "USD" : main);
  const sources = state.accounts.filter(isAssetAccount);
  const destinations = state.accounts.filter((account) => isAssetAccount(account) || isCreditCard(account));

  const defaultSource = sources.find((account) => account.id === initialFromAccountId) || sources.filter((account) => account.id !== initialToAccountId).sort((a, b) => Number(isSavingsAccount(a)) - Number(isSavingsAccount(b)) || b.balance - a.balance)[0];
  const [fromAccountId, setFromAccountId] = useState(defaultSource?.id || "");
  const [rows, setRows] = useState(() => [newRow((destinations.find((account) => account.id === initialToAccountId) || destinations.find((account) => account.id !== defaultSource?.id))?.id || "")]);
  const [date, setDate] = useState(localDateString());
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const source = sources.find((account) => account.id === fromAccountId);
  const currency = currencyOf(source);
  const unit = currency === "USD" ? "USD" : "Bs";
  const destinationOf = (row) => destinations.find((account) => account.id === row.toAccountId);
  const crosses = (row) => Boolean(source && destinationOf(row) && currencyOf(destinationOf(row)) !== currency);
  // Lo que llega se propone con la cotización (comprar dólares cuesta más que venderlos) y se
  // puede corregir con lo que de verdad cobró o pagó el banco.
  const suggested = (row) => (Number(row.amount) > 0 ? convertAmount(Number(row.amount), currency, currencyOf(destinationOf(row)), currency === "USD" ? dollar.rate : dollar.sell ?? dollar.rate) : null);
  const receivedOf = (row) => (row.received ?? (suggested(row) ? String(suggested(row)) : ""));
  const total = round(rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0));
  const remaining = round((source?.balance || 0) - total);

  const errors = useMemo(() => {
    const list = [];
    if (!source) list.push("Elige la cuenta de origen.");
    const chosen = rows.map((row) => row.toAccountId).filter(Boolean);
    if (rows.some((row) => !row.toAccountId)) list.push("Elige la cuenta de destino.");
    if (chosen.includes(fromAccountId)) list.push("El destino debe ser distinto del origen.");
    if (new Set(chosen).size !== chosen.length) list.push("Repetiste una cuenta de destino: junta esos montos en una sola fila.");
    if (rows.some((row) => !(Number(row.amount) > 0))) list.push("Escribe un monto mayor a cero en cada destino.");
    if (rows.some((row) => crosses(row) && !(Number(receivedOf(row)) > 0))) list.push("Escribe cuánto llega a la cuenta en la otra moneda.");
    if (source && total > source.balance + 0.001) list.push(`${source.name} solo tiene ${fmtBs(source.balance, currency)}.`);
    return list;
  }, [rows, source, fromAccountId, total, currency, dollar.rate, dollar.sell]);

  if (sources.length < 1 || destinations.length < 2) {
    return <div className="text-sm text-ink-soft">
      <p>Para hacer un traspaso necesitas al menos dos cuentas, por ejemplo tu banco principal y una de Ahorros. Puedes crearla en Cuentas.</p>
    </div>;
  }

  function updateRow(key, patch) { setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row)); }
  function addRow() {
    const used = new Set([fromAccountId, ...rows.map((row) => row.toAccountId)]);
    setRows((current) => [...current, newRow(destinations.find((account) => !used.has(account.id))?.id || "")]);
  }
  function changeSource(id) {
    setFromAccountId(id);
    setRows((current) => current.map((row) => ({ ...row, received: null })));
    // Si el nuevo origen estaba como destino, se libera esa fila.
    setRows((current) => current.map((row) => row.toAccountId === id ? { ...row, toAccountId: "" } : row));
  }

  function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    if (errors.length) return;
    dispatch({
      type: "TRANSFER_BETWEEN_ACCOUNTS",
      payload: {
        fromAccountId,
        date,
        description: note.trim(),
        destinations: rows.map((row) => ({ toAccountId: row.toAccountId, amount: round(row.amount), ...(crosses(row) ? { toAmount: round(receivedOf(row)) } : {}) })),
      },
    });
    onSuccess?.();
  }

  const accountLabel = (account) => `${account.name} · ${isCreditCard(account) ? `debe ${fmtBs(Math.abs(account.balance), currencyOf(account))}` : fmtBs(account.balance, currencyOf(account))}`;

  return <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
    <p className="text-sm text-ink-soft">Mueve dinero entre tus cuentas. No cuenta como ingreso ni como gasto: solo cambia dónde está.</p>

    <Field label="Desde">
      <Select value={fromAccountId} onChange={(event) => changeSource(event.target.value)}>
        {sources.map((account) => <option key={account.id} value={account.id}>{accountLabel(account)}</option>)}
      </Select>
    </Field>

    <div className="flex justify-center -my-1 text-ink-soft" aria-hidden="true"><ArrowDown size={18} /></div>

    <fieldset className="flex flex-col gap-2">
      <legend className="text-ink-soft text-xs mb-1">{rows.length > 1 ? "Hacia (repartir)" : "Hacia"} · monto en {unit}</legend>
      {rows.map((row, index) => <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] gap-2 items-center animate-fade-in-up">
        <Select aria-label={`Cuenta de destino ${index + 1}`} value={row.toAccountId} onChange={(event) => updateRow(row.key, { toAccountId: event.target.value, received: null })}>
          <option value="">Elige una cuenta</option>
          {destinations.filter((account) => account.id !== fromAccountId).map((account) => <option key={account.id} value={account.id}>{isCreditCard(account) ? `Pagar ${account.name}` : account.name}</option>)}
        </Select>
        <Input aria-label={`Monto para el destino ${index + 1}`} type="number" min="0.01" step="0.01" placeholder="0,00" value={row.amount} onChange={(event) => updateRow(row.key, { amount: event.target.value })} />
        {rows.length > 1
          ? <IconButton label={`Quitar destino ${index + 1}`} tone="danger" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}><X size={16} aria-hidden="true" /></IconButton>
          : <span className="w-10" aria-hidden="true" />}
        {crosses(row) ? <ReceivedAmount index={index} currency={currency} main={main} amount={Number(row.amount)} value={receivedOf(row)} edited={row.received != null} onChange={(received) => updateRow(row.key, { received })} /> : null}
      </div>)}
      {rows.length < destinations.length - 1 ? <button type="button" onClick={addRow} className="self-start inline-flex items-center gap-1.5 rounded px-2 -ml-2 min-h-[40px] text-sm text-teal font-medium hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <Plus size={16} aria-hidden="true" />Repartir a otra cuenta
      </button> : null}
    </fieldset>

    <div className="grid grid-cols-2 gap-3">
      <Field label="Fecha"><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} max={localDateString()} /></Field>
      <Field label="Nota (opcional)"><Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ej. Reparto del salario" /></Field>
    </div>

    {source ? <div className="rounded-lg bg-paper-raised/70 p-3 text-sm flex flex-col gap-1">
      <div className="flex justify-between"><span className="text-ink-soft">Sale de {source.name}</span><strong className="tabular-nums">{fmtBs(total, currency)}</strong></div>
      <div className="flex justify-between"><span className="text-ink-soft">Le quedará</span><strong className={`tabular-nums ${remaining < 0 ? "text-brick" : ""}`}>{fmtBs(remaining, currency)}</strong></div>
    </div> : null}

    {submitted && errors.length ? <ul role="alert" className="text-sm text-brick list-disc pl-5">{errors.map((error) => <li key={error}>{error}</li>)}</ul> : null}

    <Button type="submit">{total > 0 ? `Traspasar ${fmtBs(total, currency)}` : "Traspasar"}</Button>
  </form>;
}

// Solo entre monedas: lo que llega a la otra cuenta y el cambio que resulta.
function ReceivedAmount({ index, currency, main, amount, value, edited, onChange }) {
  const arrives = currency === "USD" ? main : "USD";
  const received = Number(value);
  const perDollar = amount > 0 && received > 0 ? (arrives === "USD" ? amount / received : received / amount) : null;
  return <>
    <span className="min-w-0 text-xs text-ink-soft tabular-nums">
      <span className="block text-sm text-ink">Llegan en {arrives === "USD" ? "dólares" : "bolivianos"}</span>
      {perDollar ? `A ${fmtBs(perDollar, main)} por dólar${edited ? "" : ", según los bancos. Corrígelo si fue otro."}` : "Lo que recibes en la otra cuenta."}
    </span>
    <Input aria-label={`Monto que llega al destino ${index + 1} en ${arrives === "USD" ? "dólares" : "bolivianos"}`} type="number" min="0.01" step="0.01" placeholder="0,00" value={value} onChange={(event) => onChange(event.target.value)} />
    <span className="w-10" aria-hidden="true" />
  </>;
}
