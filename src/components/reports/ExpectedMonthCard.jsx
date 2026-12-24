import React from "react";
import { Link } from "react-router-dom";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { getExpectedMonth } from "../../services/financial/reports.js";
import { fmtBs, fmtFecha } from "../../services/financial/format.js";
import { Badge, Card } from "../ui/primitives.jsx";

const RECURRING_URL = "/movimientos?nuevo=recurrente";

export function ExpectedMonthCard() {
  const state = useFinanceState();
  const month = getExpectedMonth(state);
  const money = (value) => fmtBs(value, state.profile.currency);
  if (!month.available) return <Card title="Ingresos y gastos esperados"><p className="text-ink-soft text-sm py-4">Añade una cuenta para calcular lo que te quedará este mes.</p></Card>;
  const row = (label, text) => <div className="flex justify-between gap-3 py-1"><dt className="text-ink-soft">{label}</dt><dd className="tabular-nums whitespace-nowrap">{text}</dd></div>;

  return <Card title="Ingresos y gastos esperados">
    <p className="text-xs text-ink-soft">Te quedaría para gastar hasta el {fmtFecha(month.end)}</p>
    <p className={`font-display text-3xl font-semibold tabular-nums mt-0.5 ${month.free < 0 ? "text-brick" : "text-teal"}`}>{money(month.free)}</p>
    {month.free < 0 ? <p className="mt-1 text-sm text-brick">No te alcanza para todo lo que falta pagar este mes.</p> : null}
    <dl className="mt-3 text-sm">
      {row("Tienes hoy", money(month.balance))}
      {row("Falta cobrar", `+ ${money(month.pendingIncome)}`)}
      {row("Falta pagar", `− ${money(month.pendingPayments)}`)}
    </dl>
    <p className="mt-2 border-t border-line pt-2 text-xs text-ink-soft tabular-nums">En lo que va del mes recibiste {money(month.received)} y gastaste {money(month.spent)}.</p>
    <PendingList title="Por cobrar" items={month.incomes} sign="+" money={money} />
    <PendingList title="Por pagar" items={month.payments} sign="−" money={money} />
    <p className="mt-3 text-xs text-ink-soft">{month.hasPlan ? "Sale de tus recurrentes, deudas y planes de ahorro. " : "Aún no hay ingresos ni pagos pendientes este mes. "}<Link to={RECURRING_URL} className="text-ochre-ink underline underline-offset-2">{month.hasPlan ? "Editar recurrentes" : "Añadir sueldo, alquiler u otros fijos"}</Link></p>
  </Card>;
}

function PendingList({ title, items, sign, money }) {
  if (!items.length) return null;
  return <div className="mt-3">
    <h3 className="text-xs font-semibold text-ink-soft">{title}</h3>
    <ul className="text-sm">{items.map((item) => <li key={item.id} className="flex items-center gap-2 py-1.5 border-b border-dotted border-line last:border-none">
      <span className="w-14 shrink-0 text-xs text-ink-soft">{fmtFecha(item.date)}</span>
      <span className="flex-1 min-w-0 truncate">{item.name}</span>
      {item.overdue ? <Badge level="warning">Sin registrar</Badge> : null}
      <span className="tabular-nums whitespace-nowrap font-medium">{sign} {money(item.amount)}</span>
    </li>)}</ul>
  </div>;
}
