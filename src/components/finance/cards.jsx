import React from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Car, CircleAlert, CircleDollarSign, Clapperboard, GraduationCap, HeartPulse, Home, Landmark, Lightbulb, MoreHorizontal, PiggyBank, Pencil, Scale, ShoppingBag, Sparkles, Trash2, TriangleAlert, Utensils, Wallet } from "lucide-react";
import { fmtBs, fmtFecha, fmtPct } from "../../services/financial/format.js";
import { isSavingsAccount } from "../../services/financial/ledger.js";
import { ProgressBar, Badge, IconButton } from "../ui/primitives.jsx";
import { goalProgress, estimateGoalCompletion, getMonthlyNeeded } from "../../services/financial/goals.js";

export function AccountCard({ account, currency = account.currency, onDelete, onEdit, onTransfer, monthSpending = 0, planName = null }) {
  const isCard = account.type === "tarjeta_credito";
  const isSavings = isSavingsAccount(account);
  const isNegative = !isCard && Number(account.balance) < 0;
  return (
    <div className="border border-line rounded-lg p-4 flex flex-col gap-1 bg-paper transition duration-200 hover:shadow-card hover:border-line-strong/50">
      <div className="flex items-center justify-between">
        <span className="flex min-w-0 items-center gap-2 font-medium text-sm">{isSavings ? <PiggyBank size={17} aria-hidden="true" className="shrink-0 text-teal" /> : null}{account.name}</span>
        <div className="flex -mr-2">{onEdit ? <IconButton onClick={onEdit} label={`Editar ${account.name}`}><Pencil size={16} aria-hidden="true" /></IconButton> : null}{onDelete ? <IconButton onClick={onDelete} tone="danger" label={`Eliminar ${account.name}`}><Trash2 size={16} aria-hidden="true" /></IconButton> : null}</div>
      </div>
      <div className={`font-display text-xl font-semibold ${isCard || isNegative ? "text-brick" : "text-teal"}`}>
        {fmtBs(isCard ? Math.abs(account.balance) : account.balance, currency)}
      </div>
      <div className="text-ink-soft text-xs">{isCard ? "Saldo utilizado" : isSavings ? "Ahorrado" : isNegative ? "Saldo en negativo" : "Saldo"}</div>
      {isCard ? <div className="text-ink-soft text-xs">Pago mínimo: {account.minimumPayment ? fmtBs(account.minimumPayment, currency) : "Por completar"} · Día de pago: {account.paymentDay || "Por completar"}</div> : null}
      <div className="mt-2 pt-2 border-t border-dotted border-line flex items-center justify-between gap-2 text-xs">
        {isSavings ? <span className="text-ink-soft">{planName ? `Plan: ${planName}` : "Suma con un traspaso en Movimientos"}</span> : <span className="text-ink-soft">Gastado este mes: <strong className="text-ink tabular-nums">{fmtBs(monthSpending, currency)}</strong></span>}
        {onTransfer ? <button type="button" onClick={onTransfer} className="-mr-1 inline-flex items-center gap-1 rounded px-1.5 min-h-[32px] font-medium text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" aria-label={`Traspasar desde ${account.name}`}><ArrowLeftRight size={13} aria-hidden="true" />Traspasar</button> : null}
      </div>
    </div>
  );
}

const CATEGORY_ICONS = {
  vivienda: Home, alimentacion: Utensils, transporte: Car, servicios: Lightbulb, salud: HeartPulse,
  educacion: GraduationCap, entretenimiento: Clapperboard, compras: ShoppingBag, deudas: Landmark,
  ahorro: PiggyBank, otros: MoreHorizontal, salario: Wallet, extra: Sparkles, saldo_inicial: CircleDollarSign,
};

// Ícono y color de una categoría (con respaldo por tipo de movimiento).
export function CategoryIcon({ category, type, size = 17 }) {
  const Icon = CATEGORY_ICONS[category?.id] || (type === "ajuste" ? Scale : type === "ingreso" ? ArrowDownLeft : ArrowUpRight);
  const color = category?.color || (type === "ingreso" ? "#1F5C56" : "#7A6A53");
  return <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ backgroundColor: `${color}1f`, color }}>
    <Icon size={size} strokeWidth={2} />
  </span>;
}

// Traspaso entre cuentas propias. "pair" muestra el traspaso completo (origen → destino);
// "out"/"in" muestran el tramo de una cuenta cuando se filtra por cuenta.
export function TransferItem({ tx, fromName, toName, currency = "BOB", perspective = "pair", onOpen, onDelete, showDate = true }) {
  const amountClass = perspective === "in" ? "text-teal" : perspective === "out" ? "text-ink" : "text-ink-soft";
  const sign = perspective === "in" ? "+ " : perspective === "out" ? "− " : "";
  const Main = onOpen ? "button" : "div";
  return (
    <div className="group flex items-center gap-1 border-b border-dotted border-line last:border-none text-sm">
      <Main {...(onOpen ? { type: "button", onClick: onOpen, "aria-label": `Ver traspaso: ${tx.description}` } : {})}
        className={`flex flex-1 min-w-0 items-center gap-3 py-2.5 text-left ${onOpen ? "-ml-2 pl-2 pr-2 rounded-md transition-colors hover:bg-paper-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" : ""}`}>
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper-raised text-ink-soft"><ArrowLeftRight size={17} /></span>
        <span className="flex-1 min-w-0">
          <span className="block truncate font-medium text-ink">{tx.description}</span>
          <span className="block text-ink-soft text-xs truncate">Traspaso · {fromName} → {toName}{showDate ? ` · ${fmtFecha(tx.date)}` : ""}</span>
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${amountClass}`}>{sign}{fmtBs(tx.amount, currency)}</span>
      </Main>
      {onDelete ? <IconButton onClick={onDelete} tone="danger" label={`Eliminar traspaso ${tx.description}`} className="hidden sm:inline-grid sm:opacity-60 sm:group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={16} aria-hidden="true" /></IconButton> : null}
    </div>
  );
}

export function TransactionItem({ tx, category, categoryName, accountName, currency = "BOB", onDelete, onEdit, showDate = true }) {
  const isIngreso = tx.type === "ingreso" || (tx.type === "ajuste" && Number(tx.balanceDelta) > 0);
  const Main = onEdit ? "button" : "div";
  return (
    <div className="group flex items-center gap-1 border-b border-dotted border-line last:border-none text-sm">
      <Main {...(onEdit ? { type: "button", onClick: onEdit, "aria-label": `Editar ${tx.description}` } : {})}
        className={`flex flex-1 min-w-0 items-center gap-3 py-2.5 text-left ${onEdit ? "-ml-2 pl-2 pr-2 rounded-md transition-colors hover:bg-paper-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" : ""}`}>
        <CategoryIcon category={category} type={tx.type} />
        <span className="flex-1 min-w-0">
          <span className="block truncate font-medium text-ink">{tx.description}</span>
          <span className="block text-ink-soft text-xs truncate">
            {categoryName} · {accountName}{showDate ? ` · ${fmtFecha(tx.date)}` : ""}
          </span>
          {tx.generated ? <Badge level="neutral">{tx.origin === "initial_balance" ? "Generado al crear la cuenta" : "Movimiento generado"}</Badge> : null}
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${isIngreso ? "text-teal" : "text-ink"}`}>
          {isIngreso ? "+" : "−"} {fmtBs(tx.amount, currency)}
        </span>
      </Main>
      {onEdit ? <IconButton onClick={onEdit} label={`Editar ${tx.description}`} className="hidden sm:inline-grid sm:opacity-60 sm:group-hover:opacity-100 focus-visible:opacity-100" tabIndex={-1}><Pencil size={16} aria-hidden="true" /></IconButton> : null}
      {onDelete ? <IconButton onClick={onDelete} tone="danger" label={`Eliminar ${tx.description}`} className="hidden sm:inline-grid sm:opacity-60 sm:group-hover:opacity-100 focus-visible:opacity-100"><Trash2 size={16} aria-hidden="true" /></IconButton> : null}
    </div>
  );
}

export function GoalCard({ goal, currency = "BOB", onDelete, onOpen, onAdd, onEdit }) {
  const { restante, progresoPct } = goalProgress(goal);
  const est = estimateGoalCompletion(goal);
  const needed = getMonthlyNeeded(goal);
  const monthYear = (date) => date.toLocaleDateString("es-BO", { month: "long", year: "numeric" });
  return (
    <div className="border border-line rounded-lg p-4 flex flex-col gap-2 bg-paper transition duration-200 hover:shadow-card hover:border-line-strong/50">
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{goal.name}</span>
        <div className="flex -mr-2">{onEdit ? <IconButton onClick={onEdit} label={`Editar ${goal.name}`}><Pencil size={16} aria-hidden="true" /></IconButton> : null}{onDelete ? <IconButton onClick={onDelete} tone="danger" label={`Eliminar ${goal.name}`}><Trash2 size={16} aria-hidden="true" /></IconButton> : null}</div>
      </div>
      <div className="text-ink-soft text-xs">
        {fmtBs(goal.current, currency)} de {fmtBs(goal.target, currency)} · {fmtPct(progresoPct)}
      </div>
      <ProgressBar value={progresoPct * 100} color="rgb(var(--teal))" />
      <div className="text-ink-soft text-xs">
        {restante === 0 ? null
          : needed?.overdue ? `La fecha era ${monthYear(needed.date)} y faltan ${fmtBs(restante, currency)}. Puedes cambiarla al editar el plan.`
          : needed ? `Para llegar en ${monthYear(needed.date)}, ahorra ${fmtBs(needed.monthly, currency)} al mes.`
          : est.months == null ? "Ponle una fecha para saber cuánto ahorrar al mes."
          : `Con ${fmtBs(goal.monthlyContribution, currency)} al mes, llegas en ${monthYear(est.date)}.`}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-ink-soft">{goal.account ? <><PiggyBank size={14} aria-hidden="true" className="shrink-0 text-teal" />Ahorras en {goal.account.name}</> : "Sin cuenta asociada: el avance se anota a mano."}</div>
      {onAdd && (
        <button onClick={onAdd} className="text-ochre-ink text-sm underline underline-offset-2 text-left py-2.5 min-h-[40px] self-start">
          {goal.account ? "Traspasar a este plan" : "Registrar aporte"}
        </button>
      )}
      {onOpen && (
        <button onClick={onOpen} className="text-ochre-ink text-sm underline underline-offset-2 text-left py-2.5 min-h-[40px] self-start">
          Simular otro aporte
        </button>
      )}
      {restante === 0 && <Badge level="positive">Meta alcanzada</Badge>}
    </div>
  );
}

export function DebtCard({ debt, currency = "BOB", onDelete, onSimulate, onPay, onEdit }) {
  return (
    <div className="border border-line rounded p-4 flex flex-col gap-1.5 bg-paper">
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{debt.name}</span>
        <div className="flex -mr-2">{onEdit ? <IconButton onClick={onEdit} label={`Editar ${debt.name}`}><Pencil size={16} aria-hidden="true" /></IconButton> : null}{onDelete ? <IconButton onClick={onDelete} tone="danger" label={`Eliminar ${debt.name}`}><Trash2 size={16} aria-hidden="true" /></IconButton> : null}</div>
      </div>
      <div className="text-ink-soft text-xs">{debt.entity}</div>
      <div className="font-display text-lg font-semibold">{fmtBs(debt.balance, currency)}</div>
      <div className="text-ink-soft text-xs">
        Cuota {fmtBs(debt.installment, currency)} · {debt.rate}% anual
        {debt.remainingInstallments ? ` · ${debt.remainingInstallments} cuotas restantes` : ""}
      </div>
      {onSimulate && (
        <button onClick={onSimulate} className="text-ochre-ink text-sm underline underline-offset-2 text-left py-2.5 min-h-[40px] self-start">
          Simular pago adicional
        </button>
      )}
      {onPay && (
        <button onClick={onPay} className="text-ochre-ink text-sm underline underline-offset-2 text-left py-2.5 min-h-[40px] self-start">
          Registrar pago
        </button>
      )}
    </div>
  );
}

const INSIGHT_LOOK = {
  danger: { icon: CircleAlert, tone: "bg-brick/10 text-brick" },
  warning: { icon: TriangleAlert, tone: "bg-ochre/15 text-ochre-ink" },
  positive: { icon: Lightbulb, tone: "bg-teal/10 text-teal" },
};

export function InsightCard({ insight, action }) {
  const { icon: Icon, tone } = INSIGHT_LOOK[insight.level] || INSIGHT_LOOK.positive;
  return (
    <div className="flex gap-3">
      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={17} /></span>
      <div className="min-w-0">
        <div className="font-medium text-sm">{insight.title}</div>
        <div className="text-ink-soft text-sm mt-0.5">{insight.detail}</div>
        {action}
      </div>
    </div>
  );
}

export function AlertBanner({ level = "warning", children }) {
  const styles = {
    danger: "bg-brick/10 border-brick text-brick",
    warning: "bg-ochre/10 border-ochre text-ochre-ink",
    positive: "bg-teal/10 border-teal text-teal",
    neutral: "bg-paper-raised border-line text-ink-soft",
  };
  return <div className={`border rounded px-4 py-3 text-sm ${styles[level]}`}>{children}</div>;
}
