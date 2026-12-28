import React from "react";
import { Link } from "react-router-dom";
import { Banknote, CreditCard, DollarSign, Landmark, Pencil, PiggyBank } from "lucide-react";
import { IconButton } from "../ui/primitives.jsx";
import { fmtBs } from "../../services/financial/format.js";
import { isCreditCard, isSavingsAccount } from "../../services/financial/ledger.js";

function iconOf(account) {
  if (isCreditCard(account)) return CreditCard;
  if (account.nativeBalance != null) return DollarSign;
  if (isSavingsAccount(account)) return PiggyBank;
  return account.type === "efectivo" ? Banknote : Landmark;
}

// Una cuenta por fila: tocarla abre sus movimientos y el lápiz la edita. En una cuenta en
// dólares manda su saldo en dólares; debajo va lo que vale hoy en bolivianos.
export function AccountRow({ account, currency, detail, onEdit }) {
  const Icon = iconOf(account);
  const card = isCreditCard(account);
  const inDollars = account.nativeBalance != null;
  const balance = card ? Math.abs(Number(account.balance) || 0) : Number(inDollars ? account.nativeBalance : account.balance) || 0;
  const owes = (card && balance > 0) || (!card && balance < 0);
  return <li className="flex items-center gap-1 border-b border-line/70 pr-1 last:border-none sm:pr-2">
    <Link to={`/movimientos?cuenta=${encodeURIComponent(account.id)}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-3.5 pl-3 pr-1 sm:gap-3 sm:pl-4 sm:pr-2 transition-colors hover:bg-paper-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal">
      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 max-[359px]:hidden sm:h-10 sm:w-10 place-items-center rounded-full ${card ? "bg-ochre/15 text-ochre-ink" : "bg-teal/10 text-teal"}`}><Icon size={18} /></span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words text-[0.9375rem] font-medium leading-snug">{account.name}</span>
        {detail ? <span className="mt-0.5 block text-xs text-ink-soft tabular-nums">{detail}</span> : null}
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className={`block whitespace-nowrap font-display text-base font-semibold leading-tight sm:text-lg ${owes ? "text-brick" : ""}`}>{fmtBs(balance, inDollars ? "USD" : currency)}</span>
        {inDollars && account.balance !== 0 ? <span className="mt-0.5 block whitespace-nowrap text-xs text-ink-soft">≈ {fmtBs(account.balance, currency)}</span> : null}
        {card ? <span className="mt-0.5 block text-xs text-ink-soft">por pagar</span> : null}
      </span>
    </Link>
    <IconButton onClick={onEdit} label={`Editar ${account.name}`} className="!my-0"><Pencil size={16} aria-hidden="true" /></IconButton>
  </li>;
}
