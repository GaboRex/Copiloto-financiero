import React, { useState } from "react";
import { ArrowLeftRight, Plus, Trash2, WalletCards } from "lucide-react";
import { useDollar, useFinanceDispatch, useFinanceState, useLedgerState } from "../context/FinanceContext.jsx";
import { AccountRow } from "../components/accounts/AccountRow.jsx";
import { AccountsSummary } from "../components/accounts/AccountsSummary.jsx";
import { AccountForm } from "../components/finance/AccountForm.jsx";
import { TransferForm } from "../components/finance/TransferForm.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { Button, Modal } from "../components/ui/primitives.jsx";
import { getSavingsBalance, getSpendableBalance, getTotalBalance } from "../services/financial/calculations.js";
import { fmtBs, isSameMonth } from "../services/financial/format.js";
import { getBlockingMovements, isAssetAccount, isCreditCard, isOperatingTransaction, isSavingsAccount, isSpendingAccount } from "../services/financial/ledger.js";

// Gastos reales de este mes por cuenta, en la moneda de cada una: útil si repartes el sueldo.
function spendingThisMonth(transactions) {
  const totals = new Map();
  const today = new Date();
  transactions.forEach((transaction) => {
    if (transaction.type !== "gasto" || !isOperatingTransaction(transaction) || !isSameMonth(transaction.date, today)) return;
    totals.set(transaction.accountId, (totals.get(transaction.accountId) || 0) + Number(transaction.nativeAmount ?? transaction.amount ?? 0));
  });
  return totals;
}

export default function Cuentas() {
  const state = useFinanceState();
  const ledger = useLedgerState();
  const dollar = useDollar();
  const [dialog, setDialog] = useState(null);
  const close = () => setDialog(null);
  const currency = state.profile.currency;
  const spending = spendingThisMonth(state.transactions);
  const editing = dialog?.type === "edit" ? ledger.accounts.find((account) => account.id === dialog.id) : null;
  const inDollars = state.accounts.filter((account) => account.nativeBalance != null);

  function detailOf(account) {
    if (isCreditCard(account)) return account.minimumPayment && account.paymentDay ? `Mínimo ${fmtBs(account.minimumPayment, currency)} · día ${account.paymentDay}` : "Falta el pago mínimo o su fecha";
    if (isSavingsAccount(account)) {
      const plan = state.goals.find((goal) => goal.linkedAccountId === account.id);
      return plan ? `Plan: ${plan.name}` : null;
    }
    if (Number(account.balance) < 0) return "Saldo en negativo";
    const spent = spending.get(account.id) || 0;
    return spent > 0 ? `Este mes: − ${fmtBs(spent, account.nativeBalance != null ? "USD" : currency)}` : "Sin gastos este mes";
  }

  const groups = [
    { key: "uso", title: "Para el día a día", accounts: state.accounts.filter(isSpendingAccount) },
    { key: "ahorros", title: "Ahorros", hint: "Aparte de tu disponible", accounts: state.accounts.filter(isSavingsAccount) },
    { key: "tarjetas", title: "Tarjetas de crédito", accounts: state.accounts.filter(isCreditCard) },
  ].filter((group) => group.accounts.length);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Cuentas</h1>
        {state.accounts.length ? <div className="flex flex-wrap gap-2">
          {state.accounts.length > 1 ? <Button size="sm" variant="secondary" onClick={() => setDialog({ type: "transfer" })}><ArrowLeftRight size={14} aria-hidden="true" /> Traspasar</Button> : null}
          <Button size="sm" onClick={() => setDialog({ type: "new" })}><Plus size={14} aria-hidden="true" /> Agregar cuenta</Button>
        </div> : null}
      </div>

      {state.accounts.length ? <>
        {state.accounts.some(isAssetAccount) ? <AccountsSummary total={getTotalBalance(state)} spendable={getSpendableBalance(state)} savings={getSavingsBalance(state)} currency={currency} dollar={dollar}
          dollars={{ count: inDollars.length, native: inDollars.reduce((sum, account) => sum + account.nativeBalance, 0) }} /> : null}
        <div className={`grid items-start gap-6 ${groups.length > 1 ? "lg:grid-cols-2" : ""}`}>
          {groups.map((group) => <section key={group.key} aria-labelledby={`grupo-${group.key}`} className="min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`grupo-${group.key}`} className="font-display text-lg font-semibold">{group.title}</h2>
              {group.hint ? <p className="text-xs text-ink-soft">{group.hint}</p> : null}
            </div>
            <ul className="mt-2 overflow-hidden rounded-xl border border-line">
              {group.accounts.map((account) => <AccountRow key={account.id} account={account} currency={currency} detail={detailOf(account)} onEdit={() => setDialog({ type: "edit", id: account.id })} />)}
            </ul>
          </section>)}
        </div>
      </> : <div className="flex flex-col items-center rounded-xl border border-line px-5 py-10 text-center">
        <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-teal/10 text-teal"><WalletCards size={22} /></span>
        <h2 className="mt-4 font-display text-lg font-semibold">Añade dónde guardas tu dinero</h2>
        <p className="mt-1 max-w-xs text-sm text-ink-soft">Con tu primera cuenta, en bolivianos o en dólares, ya puedes registrar movimientos.</p>
        <Button className="mt-5" onClick={() => setDialog({ type: "new" })}><Plus size={16} aria-hidden="true" />Agregar cuenta</Button>
      </div>}

      <Modal open={dialog?.type === "new"} onClose={close} title="Nueva cuenta"><AccountForm onSuccess={close} /></Modal>
      <Modal open={dialog?.type === "transfer"} onClose={close} title="Traspaso entre cuentas"><TransferForm onSuccess={close} /></Modal>
      <Modal open={Boolean(editing)} onClose={close} title={`Editar ${editing?.name || "cuenta"}`}>
        {editing ? <><AccountForm key={editing.id} account={editing} onSuccess={close} /><DeleteAccount key={`borrar-${editing.id}`} account={editing} transactions={ledger.transactions} onDone={close} /></> : null}
      </Modal>
      <SectionGuide section="accounts" />
    </div>
  );
}

// Eliminar vive dentro de la edición: es poco frecuente y no compite con el saldo.
function DeleteAccount({ account, transactions, onDone }) {
  const dispatch = useFinanceDispatch();
  const blocking = getBlockingMovements(transactions, account.id).length;
  return <div className="mt-4 border-t border-line pt-3">
    {blocking ? <p className="text-xs text-ink-soft">Para eliminar esta cuenta, primero reasigna o elimina {blocking === 1 ? "su movimiento" : `sus ${blocking} movimientos`}.</p>
      : <Button variant="ghost" className="w-full text-brick hover:text-brick" onClick={() => {
        if (!window.confirm(`¿Eliminar “${account.name}”? También se quitarán su saldo inicial y sus ajustes.`)) return;
        dispatch({ type: "DELETE_ACCOUNT", payload: account.id });
        onDone();
      }}><Trash2 size={16} aria-hidden="true" />Eliminar cuenta</Button>}
  </div>;
}
