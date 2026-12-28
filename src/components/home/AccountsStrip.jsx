import React from "react";
import { Link } from "react-router-dom";
import { Banknote, ChevronRight, CreditCard, Landmark, PiggyBank } from "lucide-react";
import { fmtBs } from "../../services/financial/format.js";
import { isCreditCard, isSavingsAccount } from "../../services/financial/ledger.js";

function look(account) {
  if (isCreditCard(account)) return { icon: CreditCard, note: "Usado", tone: "bg-ochre/15 text-ochre-ink" };
  if (isSavingsAccount(account)) return { icon: PiggyBank, note: "Ahorrado", tone: "bg-teal/10 text-teal" };
  return { icon: account.type === "efectivo" ? Banknote : Landmark, note: "Saldo", tone: "bg-teal/10 text-teal" };
}

// Tus cuentas, justo debajo del saldo. En celular se deslizan de lado; cada una
// abre sus movimientos y "Administrar" lleva a la página de Cuentas.
export function AccountsStrip({ accounts, currency }) {
  return <section aria-labelledby="accounts-title">
    <div className="flex items-center justify-between gap-3">
      <h2 id="accounts-title" className="font-display text-lg font-semibold">Tus cuentas</h2>
      <Link to="/cuentas" className="-mr-2 inline-flex items-center gap-0.5 rounded px-2 min-h-[44px] text-sm text-ochre-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">Administrar<ChevronRight size={15} aria-hidden="true" /></Link>
    </div>
    <ul className="accounts-strip -mx-4 -mb-1 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 pt-0.5 md:mx-0 md:mb-0 md:grid md:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] md:gap-3 md:overflow-visible md:p-0">
      {accounts.map((account) => {
        const { icon: Icon, note, tone } = look(account);
        const card = isCreditCard(account);
        const balance = card ? Math.abs(Number(account.balance) || 0) : Number(account.balance) || 0;
        return <li key={account.id} className="flex min-w-[9.5rem] flex-1 snap-start md:min-w-0">
          <Link to={`/movimientos?cuenta=${encodeURIComponent(account.id)}`} className="flex w-full min-w-0 flex-col rounded-xl border border-line bg-paper p-3 transition hover:border-line-strong/50 hover:bg-paper-raised/60 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={14} /></span>
              <span className="min-w-0 truncate text-sm">{account.name}</span>
            </span>
            <span className="mt-2 text-xs text-ink-soft">{!card && balance < 0 ? "En negativo" : account.nativeBalance > 0 && balance > 0 ? `${note} · ${fmtBs(balance, currency)}` : note}</span>
            <span className={`whitespace-nowrap font-display text-base font-semibold tabular-nums ${!card && balance < 0 ? "text-brick" : ""}`}>{account.nativeBalance != null ? fmtBs(account.nativeBalance, "USD") : fmtBs(balance, currency)}</span>
          </Link>
        </li>;
      })}
    </ul>
  </section>;
}
