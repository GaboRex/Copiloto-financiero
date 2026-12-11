import React, { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, FileUp, Pencil, ShieldCheck } from "lucide-react";
import { useFinanceDispatch, useFinanceMeta, useFinanceState } from "../context/FinanceContext.jsx";
import { DATA_STATUS } from "../repositories/contracts.js";
import { Badge, Button, Card, Field, IconButton, Input, Select } from "../components/ui/primitives.jsx";
import { AlertBanner } from "../components/finance/cards.jsx";
import { addDays, fmtBs, fmtFecha, fmtRango, localDateString } from "../services/financial/format.js";
import { readPdfFile } from "../services/import/statements/pdfText.js";
import { parseStatement } from "../services/import/statements/index.js";
import { bankBalanceToday, guessAccount, importableAccounts, loadKnownAccounts, rememberAccounts, reviewStatement, transferOptions, transferWarning } from "../services/import/statementReview.js";

const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal";
const count = (n) => `${n} ${n === 1 ? "movimiento" : "movimientos"}`;

export default function Importar() {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const { status } = useFinanceMeta();
  const currency = state.profile.currency;
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [statement, setStatement] = useState(null);
  const [accountId, setAccountId] = useState("");
  const [items, setItems] = useState([]);
  const [adjust, setAdjust] = useState(false);
  const [done, setDone] = useState(null);
  const accounts = importableAccounts(state);

  function chooseAccount(id, source = statement) {
    setAccountId(id);
    setAdjust(false);
    setItems(id ? reviewStatement(state, source, id, loadKnownAccounts()).items : []);
  }

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const parsed = parseStatement(await readPdfFile(file));
      setStatement(parsed);
      chooseAccount(guessAccount(state, parsed, loadKnownAccounts()), parsed);
      window.scrollTo({ top: 0 });
    } catch (failure) {
      setError(failure.userMessage || "No pudimos leer el archivo. Comprueba que sea el PDF original de tu banco.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStatement(null); setItems([]); setAccountId(""); setAdjust(false); setDone(null); setError("");
  }
  const update = (id, changes) => setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  const selected = items.filter((item) => item.selected);
  const account = state.accounts.find((item) => item.id === accountId);
  const net = selected.reduce((sum, item) => sum + item.signed, 0);
  const after = Math.round(((account?.balance || 0) + net) * 100) / 100;
  // La comparación con el banco solo tiene sentido si el extracto es reciente.
  const recent = statement && statement.to >= localDateString(addDays(new Date(), -7));
  const bankBalance = recent && account ? bankBalanceToday(state, accountId, statement) : null;
  const difference = bankBalance === null ? 0 : Math.round((bankBalance - after) * 100) / 100;

  function confirm() {
    if (!account) return;
    rememberAccounts(statement, accountId, selected);
    if (selected.length) dispatch({ type: "IMPORT_STATEMENT", payload: { accountId, items: selected } });
    const adjusted = adjust && difference !== 0 && bankBalance >= 0;
    if (adjusted) dispatch({ type: "ADJUST_ACCOUNT_BALANCE", payload: { id: accountId, balance: bankBalance } });
    setDone({ total: selected.length, account: account.name, adjusted });
    window.scrollTo({ top: 0 });
  }

  // Si el guardado falló, los cambios se deshicieron: se vuelve a la revisión para reintentar.
  if (done && [DATA_STATUS.ERROR, DATA_STATUS.SESSION_EXPIRED].includes(status)) return <div className="flex flex-col gap-5">
    <Title />
    <div role="alert"><AlertBanner level="warning">No pudimos guardar los movimientos. Revisa tu conexión y vuelve a intentarlo.</AlertBanner></div>
    <Button className="self-start" onClick={() => setDone(null)}>Volver a la revisión</Button>
  </div>;

  if (done && status === DATA_STATUS.SAVING) return <div className="flex flex-col gap-5"><Title /><Card><p role="status" className="text-sm text-ink-soft">Guardando…</p></Card></div>;

  if (done) return <div className="flex flex-col gap-5">
    <Title />
    <Card className="flex flex-col items-center gap-3 py-8 text-center">
      <CheckCircle2 size={40} className="text-teal" aria-hidden="true" />
      <h2 className="font-display text-xl font-semibold" role="status">{done.total ? `${count(done.total)} en ${done.account}` : `Saldo de ${done.account} actualizado`}</h2>
      <p className="max-w-sm text-sm text-ink-soft">{done.adjusted && done.total ? "También igualamos el saldo con el del banco. " : ""}Puedes editar o eliminar cualquiera desde Movimientos.</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link to="/movimientos" className={`inline-flex min-h-[44px] items-center rounded bg-ink px-4 text-sm font-medium text-paper hover:bg-ink/85 ${focus}`}>Ver movimientos</Link>
        <Button variant="secondary" onClick={reset}>Importar otro</Button>
      </div>
    </Card>
  </div>;

  if (!statement) return <div className="flex flex-col gap-5">
    <Title />
    {error ? <div role="alert"><AlertBanner level="warning">{error}</AlertBanner></div> : null}
    {!accounts.length ? <Card><p className="text-sm text-ink-soft">Primero <Link to="/cuentas" className="underline">agrega la cuenta</Link> a la que pertenece el extracto.</p></Card>
      : <Card className="flex flex-col items-center gap-4 py-8 text-center">
        <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-teal/10 text-teal"><FileUp size={26} /></span>
        <div>
          <h2 className="font-display text-xl font-semibold">Sube el PDF de tu banco</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">Leemos tus movimientos, tú los revisas y solo se guarda lo que confirmes.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2"><Badge>Banco Sol</Badge><Badge>BNB</Badge><Badge>BISA</Badge></div>
        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleFile} />
        <Button size="lg" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? "Leyendo…" : "Elegir PDF"}</Button>
        <p className="flex items-center gap-1.5 text-xs text-ink-soft"><ShieldCheck size={15} aria-hidden="true" className="shrink-0 text-teal" />El archivo se lee en tu dispositivo: no se sube a ningún lado.</p>
      </Card>}
  </div>;

  const groups = [
    { key: "new", title: "Nuevos", list: items.filter((item) => item.status === "new") },
    { key: "registered", title: "Ya registrados", hint: "Coinciden con movimientos que ya tienes. Márcalos solo si son distintos.", list: items.filter((item) => item.status === "registered") },
    { key: "before", title: "Anteriores a tu saldo", hint: "Son de antes de fijar el saldo de esta cuenta, así que ya están incluidos en él.", list: items.filter((item) => item.status === "before_baseline") },
  ].filter((group) => group.list.length);

  return <div className="flex flex-col gap-5">
    <Title onBack={reset} />
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="font-display text-lg font-semibold">{statement.bankName}</h2>
        <p className="text-sm text-ink-soft">{fmtRango(statement.from, statement.to)} · {count(statement.rows.length)} · cuenta {statement.accountNumber}</p>
      </div>
      <Field label="¿A qué cuenta corresponde?"><Select value={accountId} onChange={(event) => chooseAccount(event.target.value)}><option value="">Elige una cuenta</option>{accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></Field>
    </Card>

    {groups.map((group) => <section key={group.key} aria-labelledby={`grupo-${group.key}`}>
      <h2 id={`grupo-${group.key}`} className="mb-1 font-display font-semibold">{group.title} <span className="font-sans text-sm font-normal text-ink-soft">({group.list.length})</span></h2>
      {group.hint ? <p className="mb-2 text-xs text-ink-soft">{group.hint}</p> : null}
      <Card className="!py-1">{group.list.map((item) => <ReviewRow key={item.id} item={item} state={state} accountId={accountId} currency={currency} onChange={(changes) => update(item.id, changes)} />)}</Card>
    </section>)}

    {account ? <>
      <Card className="text-sm text-ink-soft">
        <p>{account.name} quedará en <strong className="text-ink tabular-nums">{fmtBs(after, currency)}</strong>{difference !== 0 ? <>; según el banco, <strong className="text-ink tabular-nums">{fmtBs(bankBalance, currency)}</strong>.</> : recent ? ", igual que en el banco." : "."}</p>
        {difference !== 0 && bankBalance >= 0 ? <label className="mt-1 flex min-h-[40px] items-center gap-2 text-ink"><input type="checkbox" checked={adjust} onChange={(event) => setAdjust(event.target.checked)} className="h-5 w-5 accent-teal" /> Igualar al saldo del banco</label> : null}
      </Card>
      {/* Deja libre la barra inferior del móvil y su botón central. */}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 md:bottom-4">
        <Button size="lg" className="w-full shadow-card" onClick={confirm} disabled={!selected.length && !(adjust && difference !== 0)}>{selected.length ? `Guardar ${count(selected.length)}` : adjust ? "Igualar saldo" : "Nada que guardar"}</Button>
      </div>
    </> : null}
  </div>;
}

function Title({ onBack }) {
  const inner = <><ArrowLeft size={16} aria-hidden="true" />{onBack ? "Elegir otro archivo" : "Movimientos"}</>;
  const style = `inline-flex min-h-[40px] items-center gap-1.5 rounded text-sm text-ink-soft hover:text-ink ${focus}`;
  return <div>
    {onBack ? <button type="button" onClick={onBack} className={style}>{inner}</button> : <Link to="/movimientos" className={style}>{inner}</Link>}
    <h1 className="font-display text-2xl font-semibold">Importar extracto</h1>
  </div>;
}

function ReviewRow({ item, state, accountId, currency, onChange }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const transfers = transferOptions(state, accountId, item.type);
  const categories = state.categories.filter((category) => category.type === item.type && !category.system);
  const warning = item.selected && item.transferAccountId ? transferWarning(state, item, item.transferAccountId) : "";
  const income = item.type === "ingreso";
  function choose(value) {
    if (value.startsWith("t:")) onChange({ transferAccountId: value.slice(2) });
    else onChange({ transferAccountId: "", category: value.slice(2) });
  }
  return <div className="flex gap-3 border-b border-dotted border-line py-3 last:border-none">
    <input id={id} type="checkbox" checked={item.selected} onChange={(event) => onChange({ selected: event.target.checked })} className="mt-1 h-5 w-5 shrink-0 accent-teal" />
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className={`flex items-start justify-between gap-3 text-sm ${item.selected ? "" : "opacity-60"}`}>
        <span className="min-w-0">
          <span className="block break-words font-medium">{item.description}</span>
          <span className="block text-xs text-ink-soft">{fmtFecha(item.date)}{item.time ? ` · ${item.time}` : ""}{item.matchedDescription ? ` · Coincide con “${item.matchedDescription}”` : ""}</span>
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${income ? "text-teal" : "text-ink"}`}>{income ? "+" : "−"} {fmtBs(item.amount, currency)}</span>
      </label>
      {item.selected ? <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select className="min-w-0 flex-1" aria-label={`Categoría de ${item.description}`} value={item.transferAccountId ? `t:${item.transferAccountId}` : `c:${item.category}`} onChange={(event) => choose(event.target.value)}>
          <optgroup label="Categoría">{categories.map((category) => <option key={category.id} value={`c:${category.id}`}>{category.name}</option>)}</optgroup>
          {transfers.length ? <optgroup label="Entre tus cuentas">{transfers.map((account) => <option key={account.id} value={`t:${account.id}`}>{income ? "Traspaso desde" : "Traspaso a"} {account.name}</option>)}</optgroup> : null}
        </Select>
        {!editing ? <IconButton label={`Cambiar descripción de ${item.description}`} onClick={() => setEditing(true)}><Pencil size={16} aria-hidden="true" /></IconButton> : <Input autoFocus className="w-full" aria-label="Descripción" value={item.description} maxLength={120} onChange={(event) => onChange({ description: event.target.value })} onBlur={() => setEditing(false)} onKeyDown={(event) => { if (event.key === "Enter") setEditing(false); }} />}
      </div> : null}
      {item.sameDayAsBaseline && item.status === "new" ? <p className="mt-1 text-xs text-ochre-ink">Es del mismo día en que fijaste el saldo: desmárcalo si ya estaba incluido.</p> : null}
      {warning ? <p className="mt-1 text-xs text-ochre-ink">{warning}</p> : null}
    </div>
  </div>;
}
