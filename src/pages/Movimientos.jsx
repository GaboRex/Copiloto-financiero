import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, CalendarClock, FileUp, Pencil, Plus, ReceiptText, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useFinanceDispatch, useFinanceState, useLedgerState } from "../context/FinanceContext.jsx";
import { TransactionItem, TransferItem } from "../components/finance/cards.jsx";
import { TransferForm } from "../components/finance/TransferForm.jsx";
import { TransactionForm } from "../components/finance/TransactionForm.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { Button, Card, Field, IconButton, Input, Modal, Select } from "../components/ui/primitives.jsx";
import { fmtBs, localDateString } from "../services/financial/format.js";
import { getTransactionBalanceDelta } from "../services/financial/ledger.js";
import { showToast } from "../components/DataStatus.jsx";

export default function Movimientos() {
  const state = useFinanceState();
  const ledger = useLedgerState();
  const dispatch = useFinanceDispatch();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [modalOpen, setModalOpen] = useState(["gasto", "ingreso"].includes(params.get("nuevo")));
  const [transferOpen, setTransferOpen] = useState(params.get("nuevo") === "traspaso");
  const [viewingTransfer, setViewingTransfer] = useState(null);
  const [movementType, setMovementType] = useState(params.get("nuevo") === "ingreso" ? "ingreso" : "gasto");
  const [editing, setEditing] = useState(null);
  const [recurringOpen, setRecurringOpen] = useState(params.get("nuevo") === "recurrente");
  const [filtroCategoria, setFiltroCategoria] = useState(() => (state.categories.some((category) => category.id === params.get("categoria")) ? params.get("categoria") : "todas"));
  const [filtroCuenta, setFiltroCuenta] = useState(() => (state.accounts.some((account) => account.id === params.get("cuenta")) ? params.get("cuenta") : "todas"));
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState("reciente");
  const [filtersOpen, setFiltersOpen] = useState(filtroCuenta !== "todas" || filtroCategoria !== "todas"); // al llegar desde una cuenta o categoría, el filtro queda a la vista
  const activeFilters = Number(filtroCategoria !== "todas") + Number(filtroCuenta !== "todas") + Number(orden !== "reciente");
  // Al cerrar, quitamos ?nuevo= para que recargar la página no vuelva a abrir el formulario.
  function cerrarNuevo() { setModalOpen(false); setTransferOpen(false); setRecurringOpen(false); if (params.get("nuevo")) setParams({}, { replace: true }); }
  const accountName = (id) => state.accounts.find((account) => account.id === id)?.name || "Cuenta eliminada";
  function eliminarTraspaso(item) {
    if (!window.confirm(`¿Eliminar el traspaso de ${nativeText(item, state.profile.currency)} de ${accountName(item.fromAccountId)} a ${accountName(item.toAccountId)}? Los saldos de ambas cuentas se revertirán.`)) return false;
    dispatch({ type: "DELETE_TRANSFER", payload: item.transferGroupId });
    return true;
  }

  // Al ver una sola cuenta en dólares, el neto del día también va en dólares.
  const dollarView = state.accounts.find((account) => account.id === filtroCuenta)?.nativeBalance != null;
  const grouped = orden === "reciente" || orden === "antiguo";
  // Borrar no pide confirmación: el aviso permite deshacerlo (vuelve igual, con su id).
  // Se guarda y se restaura el movimiento del libro, en la moneda de su cuenta.
  const inLedger = (transaction) => ledger.transactions.find((item) => item.id === transaction.id) || transaction;
  function eliminar(shown) {
    const transaction = inLedger(shown);
    dispatch({ type: "DELETE_TRANSACTION", payload: transaction.id });
    showToast({
      text: `“${transaction.description}” eliminado`,
      actionLabel: "Deshacer",
      onAction: () => dispatch({ type: "ADD_TRANSACTION", payload: { ...transaction } }),
    });
    return true;
  }
  function abrirNuevo(tipo) { setMovementType(tipo); setModalOpen(true); }
  const movimientosFiltrados = useMemo(() => {
    let list = [...state.transactions];
    if (filtroCategoria !== "todas") list = list.filter((transaction) => transaction.category === filtroCategoria);
    if (filtroCuenta !== "todas") list = list.filter((transaction) => transaction.accountId === filtroCuenta);
    if (busqueda.trim()) list = list.filter((transaction) => transaction.description.toLowerCase().includes(busqueda.toLowerCase()));
    list = collapseTransfers(list, filtroCuenta, state.transactions);
    return list.sort((a, b) => orden === "reciente" ? new Date(b.date) - new Date(a.date) : orden === "antiguo" ? new Date(a.date) - new Date(b.date) : orden === "mayor" ? b.amount - a.amount : a.amount - b.amount);
  }, [state.transactions, filtroCategoria, filtroCuenta, busqueda, orden]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3"><h1 className="font-display text-2xl font-semibold">Movimientos</h1><div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => navigate("/importar")}><FileUp size={14} /> Extracto</Button><Button size="sm" variant="secondary" onClick={() => setRecurringOpen(true)}><CalendarClock size={14} /> Recurrentes</Button><Button size="sm" variant="secondary" onClick={() => setTransferOpen(true)}><ArrowLeftRight size={14} /> Traspaso</Button><Button size="sm" onClick={() => abrirNuevo("gasto")}><Plus size={14} /> Nuevo movimiento</Button></div></div>
      <Card className="!p-4 sm:!p-5">
        <div className="flex gap-2 sm:hidden">
          <label className="relative flex-1">
            <span className="sr-only">Buscar movimientos</span>
            <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <Input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar descripción" className="w-full pl-9" />
          </label>
          <Button variant="secondary" aria-expanded={filtersOpen} aria-controls="movement-filters" onClick={() => setFiltersOpen((open) => !open)}>
            <SlidersHorizontal size={16} aria-hidden="true" />Filtros{activeFilters ? <span className="ml-0.5 rounded-full bg-brand text-on-brand text-xs min-w-5 h-5 px-1.5 grid place-items-center">{activeFilters}</span> : null}
          </Button>
        </div>
        <div id="movement-filters" className={`${filtersOpen ? "grid" : "hidden"} sm:grid sm:grid-cols-4 gap-3 mt-3 sm:mt-0`}>
          <div className="hidden sm:block"><Field label="Buscar"><Input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Descripción..." /></Field></div>
          <Field label="Categoría"><Select value={filtroCategoria} onChange={(event) => setFiltroCategoria(event.target.value)}><option value="todas">Todas</option>{state.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field>
          <Field label="Cuenta"><Select value={filtroCuenta} onChange={(event) => setFiltroCuenta(event.target.value)}><option value="todas">Todas</option>{state.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Select></Field>
          <Field label="Ordenar por"><Select value={orden} onChange={(event) => setOrden(event.target.value)}><option value="reciente">Más reciente</option><option value="antiguo">Más antiguo</option><option value="mayor">Mayor monto</option><option value="menor">Menor monto</option></Select></Field>
        </div>
      </Card>
      {movimientosFiltrados.length === 0
        ? <EmptyMovements filtered={state.transactions.length > 0} onClear={() => { setBusqueda(""); setFiltroCategoria("todas"); setFiltroCuenta("todas"); }} onNew={() => abrirNuevo("gasto")} />
        : <Card className="!py-2">{(grouped ? groupByDay(movimientosFiltrados, dollarView) : [{ key: "all", items: movimientosFiltrados }]).map((group) => <section key={group.key} aria-label={group.label} className="stagger">
            {group.label ? <div className="sticky top-[52px] md:top-0 z-10 -mx-5 px-5 py-2 bg-paper/95 backdrop-blur flex items-center justify-between border-b border-line/70 first:mt-0 mt-2"><h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft first-letter:uppercase">{group.label}</h2><span className={`text-xs tabular-nums ${group.net >= 0 ? "text-teal" : "text-ink-soft"}`}>{group.net >= 0 ? "+" : "−"} {fmtBs(Math.abs(group.net), dollarView ? "USD" : state.profile.currency)}</span></div> : null}
            {group.items.map((transaction) => transaction.type === "transferencia" ? <TransferItem key={transaction.id} tx={transaction} showDate={!grouped} currency={state.profile.currency} fromName={accountName(transaction.fromAccountId)} toName={accountName(transaction.toAccountId)} perspective={transaction.perspective} onOpen={transaction.transferGroupId ? () => setViewingTransfer(transaction) : null} onDelete={transaction.transferGroupId ? () => eliminarTraspaso(transaction) : null} /> : <TransactionItem key={transaction.id} tx={transaction} showDate={!grouped} category={state.categories.find((category) => category.id === transaction.category)} categoryName={state.categories.find((category) => category.id === transaction.category)?.name || (transaction.type === "ajuste" ? "Ajuste de saldo" : transaction.category)} accountName={state.accounts.find((account) => account.id === transaction.accountId)?.name || "Cuenta eliminada"} currency={state.profile.currency} onEdit={!transaction.generated ? () => setEditing(inLedger(transaction)) : null} onDelete={!transaction.generated ? () => eliminar(transaction) : null} />)}
          </section>)}</Card>}
      <Modal open={modalOpen} onClose={cerrarNuevo} title="Nuevo movimiento"><TransactionForm key={movementType} initialType={movementType} onSuccess={cerrarNuevo} /></Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Editar ${editing?.description || "movimiento"}`}><TransactionForm key={editing?.id} transaction={editing} onSuccess={() => setEditing(null)} />{editing ? <div className="mt-3 border-t border-line pt-3"><Button variant="ghost" className="w-full text-brick hover:text-brick" onClick={() => { if (eliminar(editing)) setEditing(null); }}><Trash2 size={16} aria-hidden="true" />Eliminar movimiento</Button></div> : null}</Modal>
      <Modal open={transferOpen} onClose={cerrarNuevo} title="Traspaso entre cuentas"><TransferForm onSuccess={cerrarNuevo} initialFromAccountId={params.get("desde")} initialToAccountId={params.get("hacia")} /></Modal>
      <Modal open={Boolean(viewingTransfer)} onClose={() => setViewingTransfer(null)} title="Traspaso">{viewingTransfer ? <TransferDetail item={viewingTransfer} currency={state.profile.currency} fromName={accountName(viewingTransfer.fromAccountId)} toName={accountName(viewingTransfer.toAccountId)} onDelete={() => { if (eliminarTraspaso(viewingTransfer)) setViewingTransfer(null); }} /> : null}</Modal>
      <Modal open={recurringOpen} onClose={cerrarNuevo} title="Ingresos y gastos recurrentes"><RecurringManager /></Modal>
      <SectionGuide section="movements" />
    </div>
  );
}

// Un traspaso son dos asientos (sale de una cuenta, entra en otra). Sin filtro de cuenta
// se muestra como una sola fila "origen → destino"; filtrando por cuenta, solo su tramo.
function collapseTransfers(list, accountFilter, allTransactions) {
  const legsByGroup = new Map();
  allTransactions.forEach((transaction) => {
    if (transaction.type !== "transferencia" || !transaction.transferGroupId) return;
    const legs = legsByGroup.get(transaction.transferGroupId) || [];
    legs.push(transaction);
    legsByGroup.set(transaction.transferGroupId, legs);
  });
  const shown = new Set();
  const result = [];
  for (const transaction of list) {
    if (transaction.type !== "transferencia") { result.push(transaction); continue; }
    const legs = legsByGroup.get(transaction.transferGroupId) || [transaction];
    const outgoing = legs.find((leg) => Number(leg.balanceDelta) < 0);
    const incoming = legs.find((leg) => Number(leg.balanceDelta) > 0);
    const route = { fromAccountId: outgoing?.accountId, toAccountId: incoming?.accountId, receivedDollars: outgoing?.nativeAmount == null ? incoming?.nativeAmount : null };
    if (accountFilter !== "todas") {
      result.push({ ...transaction, ...route, perspective: Number(transaction.balanceDelta) < 0 ? "out" : "in" });
      continue;
    }
    if (shown.has(transaction.transferGroupId)) continue;
    shown.add(transaction.transferGroupId);
    result.push({ ...(outgoing || transaction), ...route, perspective: "pair", netDelta: 0 });
  }
  return result;
}

const nativeText = (item, currency) => (item.nativeAmount != null ? fmtBs(item.nativeAmount, "USD") : fmtBs(item.amount, currency));

function TransferDetail({ item, currency, fromName, toName, onDelete }) {
  return <div className="flex flex-col gap-4">
    <div className="rounded-xl bg-paper-raised/70 p-4 text-center">
      <p className="font-display text-3xl font-semibold tabular-nums">{nativeText(item, currency)}</p>
      {item.nativeAmount != null ? <p className="text-sm text-ink-soft tabular-nums">{fmtBs(item.amount, currency)}</p> : item.receivedDollars ? <p className="text-sm text-ink-soft tabular-nums">Llegaron {fmtBs(item.receivedDollars, "USD")}, a {fmtBs(item.amount / item.receivedDollars, currency)} por dólar</p> : null}
      <p className="mt-2 text-sm"><strong>{fromName}</strong> <span className="text-ink-soft">→</span> <strong>{toName}</strong></p>
      <p className="mt-1 text-xs text-ink-soft">{new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${String(item.date).slice(0, 10)}T12:00:00`))}</p>
    </div>
    <p className="text-sm">{item.description}</p>
    <p className="text-xs text-ink-soft">Los traspasos no cuentan como ingreso ni gasto. Para corregir uno, elimínalo y vuelve a crearlo.</p>
    <Button variant="ghost" className="w-full text-brick hover:text-brick" onClick={onDelete}><Trash2 size={16} aria-hidden="true" />Eliminar traspaso</Button>
  </div>;
}

// Agrupa por día con etiqueta amigable y saldo neto del día.
function groupByDay(transactions, inDollars = false) {
  const today = localDateString();
  const yesterday = localDateString(new Date(Date.now() - 86400000));
  const groups = [];
  for (const transaction of transactions) {
    const key = String(transaction.date).slice(0, 10);
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const label = key === today ? "Hoy" : key === yesterday ? "Ayer" : new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${key}T12:00:00`));
      group = { key, label, items: [], net: 0 };
      groups.push(group);
    }
    group.items.push(transaction);
    group.net += transaction.netDelta ?? (inDollars && transaction.nativeAmount != null ? Math.sign(getTransactionBalanceDelta(transaction)) * transaction.nativeAmount : getTransactionBalanceDelta(transaction));
  }
  return groups;
}

function EmptyMovements({ filtered, onClear, onNew }) {
  return <Card className="text-center py-10">
    <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-teal/10 text-teal animate-pop-in"><ReceiptText size={22} aria-hidden="true" /></span>
    <p className="font-display text-lg font-semibold mt-4">{filtered ? "Nada coincide con tu búsqueda" : "Aún no registras movimientos"}</p>
    <p className="text-sm text-ink-soft mt-1 max-w-xs mx-auto">{filtered ? "Prueba con otra palabra o quita los filtros." : "Registra tu primer gasto o ingreso para ver aquí tu historial."}</p>
    <div className="mt-5 flex justify-center">{filtered ? <Button variant="secondary" onClick={onClear}>Quitar filtros</Button> : <Button onClick={onNew}><Plus size={16} aria-hidden="true" />Registrar gasto</Button>}</div>
  </Card>;
}

function RecurringManager() {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const [form, setForm] = useState({ kind: "gasto", name: "", amount: "", dayOfMonth: "1", category: "" });
  const [editingRecurring, setEditingRecurring] = useState(null);
  const items = [...(state.recurringIncomes || []).map((item) => ({ ...item, kind: "ingreso" })), ...(state.recurringExpenses || []).map((item) => ({ ...item, kind: "gasto" }))];
  const categories = state.categories.filter((category) => category.type === form.kind && !category.system);

  function save(event) {
    event.preventDefault();
    const recurringAmount = Number(form.amount);
    const day = Number(form.dayOfMonth);
    if (!form.name.trim() || !(recurringAmount > 0) || day < 1 || day > 31) return;
    dispatch({ type: editingRecurring ? "UPDATE_RECURRING_ITEM" : "ADD_RECURRING_ITEM", payload: { ...form, ...(editingRecurring ? { id: editingRecurring.id } : {}), name: form.name.trim(), amount: recurringAmount, dayOfMonth: day, category: form.category || categories[0]?.id, frequency: "mensual", active: true } });
    setForm({ kind: form.kind, name: "", amount: "", dayOfMonth: "1", category: "" });
    setEditingRecurring(null);
  }

  return <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-2">{items.length ? items.map((item) => <div key={`${item.kind}-${item.id}`} className="flex items-center justify-between gap-3 rounded bg-paper-raised p-3 text-sm"><div><strong>{item.name}</strong><div className="text-xs text-ink-soft">{item.kind === "ingreso" ? "Ingreso" : "Gasto"} · día {item.dayOfMonth || "sin fecha"} · {fmtBs(item.amount, state.profile.currency)}</div></div><div className="flex -mr-1"><IconButton label={`Editar recurrente ${item.name}`} onClick={() => { setEditingRecurring(item); setForm({ kind: item.kind, name: item.name, amount: String(item.amount), dayOfMonth: String(item.dayOfMonth || 1), category: item.category || "" }); }}><Pencil size={16} aria-hidden="true" /></IconButton><IconButton tone="danger" label={`Eliminar recurrente ${item.name}`} onClick={() => { if (window.confirm(`Eliminar el movimiento recurrente “${item.name}”?`)) dispatch({ type: "DELETE_RECURRING_ITEM", payload: { id: item.id, kind: item.kind } }); }}><Trash2 size={16} aria-hidden="true" /></IconButton></div></div>) : <p className="text-sm text-ink-soft">Todavía no tienes movimientos recurrentes.</p>}</div>
    <form onSubmit={save} className="border-t border-line pt-4 flex flex-col gap-3"><div className="grid grid-cols-2 gap-3"><Field label="Tipo"><Select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value, category: "" })}><option value="ingreso">Ingreso</option><option value="gasto">Gasto</option></Select></Field><Field label="Día del mes"><Input type="number" min="1" max="31" value={form.dayOfMonth} onChange={(event) => setForm({ ...form, dayOfMonth: event.target.value })} /></Field></div><Field label="Nombre"><Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></Field><div className="grid grid-cols-2 gap-3"><Field label="Monto"><Input type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required /></Field><Field label="Categoría"><Select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field></div><Button type="submit">{editingRecurring ? "Guardar recurrente" : "Añadir recurrente"}</Button>{editingRecurring ? <Button variant="ghost" onClick={() => { setEditingRecurring(null); setForm({ kind: "gasto", name: "", amount: "", dayOfMonth: "1", category: "" }); }}>Cancelar edición</Button> : null}</form>
  </div>;
}
