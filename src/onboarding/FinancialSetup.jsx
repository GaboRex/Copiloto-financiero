import React, { useState } from "react";
import { CheckCircle2, Pencil, Trash2, WalletCards } from "lucide-react";
import { useFinanceDispatch, useLedgerState } from "../context/FinanceContext.jsx";
import { AccountForm } from "../components/finance/AccountForm.jsx";
import { Button, Card, IconButton, Modal } from "../components/ui/primitives.jsx";
import { fmtBs } from "../services/financial/format.js";
import { baseCurrency, isDollarAccount } from "../services/financial/currency.js";
import { getBlockingMovements } from "../services/financial/ledger.js";
import { OnboardingProgress } from "./OnboardingProgress.jsx";

export function FinancialSetup({ onBack, onContinue }) {
  const state = useLedgerState();
  const dispatch = useFinanceDispatch();
  const [editing, setEditing] = useState(null);
  const hasAccount = state.accounts.length > 0;

  function deleteAccount(account) {
    if (window.confirm(`¿Eliminar “${account.name}”? También se retirará su saldo inicial.`)) dispatch({ type: "DELETE_ACCOUNT", payload: account.id });
  }

  return (
    <div className="min-h-screen px-4 sm:px-6 py-8 sm:py-12 animate-fade-in-up">
      <div className="w-full max-w-3xl mx-auto">
        <OnboardingProgress current={1} />
        <div className="text-center mb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold">Cuentas y saldos</h1>
          <p className="text-ink-soft text-sm mt-2 max-w-xl mx-auto">Añade al menos una cuenta para establecer tu punto de partida. Si tiene saldo, se registrará como un ingreso llamado “Saldo inicial” en la fecha que indiques.</p>
        </div>
        <Card className="shadow-card">
          <div className="grid md:grid-cols-[1fr_0.9fr] gap-6">
            <div><h2 className="font-display text-lg font-semibold">Añade una cuenta</h2><p className="text-ink-soft text-sm mt-1 mb-4">Indica dónde tienes tu dinero, cuánto hay y desde qué fecha.</p><AccountForm submitLabel="Añadir cuenta" /></div>
            <div className="border-t md:border-t-0 md:border-l border-line pt-5 md:pt-0 md:pl-6">
              <h3 className="font-medium text-sm flex items-center gap-2"><WalletCards size={16} /> Tus cuentas</h3>
              <div className="flex flex-col gap-2 mt-3 stagger">{state.accounts.length === 0 ? <p className="text-ink-soft text-sm">Todavía no añadiste ninguna cuenta.</p> : state.accounts.map((account) => (
                <div key={account.id} className="flex items-center justify-between gap-2 rounded bg-paper-raised p-3 text-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><CheckCircle2 size={15} aria-hidden="true" className="shrink-0 text-teal" /><span className="min-w-0 break-words">{account.name}</span></div>
                    <div className="pl-[23px] font-medium tabular-nums">{fmtBs(account.type === "tarjeta_credito" ? Math.abs(account.balance) : account.balance, isDollarAccount(account, baseCurrency(state)) ? "USD" : state.profile.currency)}</div>
                  </div>
                  <div className="flex shrink-0 -mr-2">
                    <IconButton onClick={() => setEditing(account)} label={`Editar ${account.name}`}><Pencil size={16} aria-hidden="true" /></IconButton>
                    {/* Con movimientos propios se elimina desde Cuentas, que explica qué hacer con ellos. */}
                    {getBlockingMovements(state.transactions, account.id).length ? null : <IconButton onClick={() => deleteAccount(account)} tone="danger" label={`Eliminar ${account.name}`}><Trash2 size={16} aria-hidden="true" /></IconButton>}
                  </div>
                </div>
              ))}</div>
            </div>
          </div>
        </Card>
        {!hasAccount ? <p className="text-center text-xs text-ink-soft mt-4">Necesitas al menos una cuenta para continuar.</p> : null}
        <div className="flex items-center justify-between gap-3 mt-5"><Button variant="secondary" onClick={onBack}>Atrás</Button><Button disabled={!hasAccount} onClick={onContinue}>Finalizar configuración</Button></div>
        <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Editar ${editing?.name || "cuenta"}`}><AccountForm key={editing?.id} account={editing} onSuccess={() => setEditing(null)} /></Modal>
      </div>
    </div>
  );
}
