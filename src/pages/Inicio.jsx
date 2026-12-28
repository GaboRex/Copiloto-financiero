import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, Circle, Scale } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Button, Card, Modal, ProgressBar } from "../components/ui/primitives.jsx";
import { PurchaseCheck } from "../components/finance/PurchaseCheck.jsx";
import { FinancialScoreGauge } from "../components/finance/FinancialScoreGauge.jsx";
import { InsightCard } from "../components/finance/cards.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { CopilotBot } from "../components/brand/CopilotBot.jsx";
import { greeting } from "../layout/AppShell.jsx";
import { MonthPaceCard } from "../components/finance/MonthPace.jsx";
import { DollarRatesCard } from "../components/finance/DollarRates.jsx";
import { AccountsStrip } from "../components/home/AccountsStrip.jsx";
import { AvailableHero } from "../components/home/AvailableHero.jsx";
import { TransactionForm } from "../components/finance/TransactionForm.jsx";
import { getHomeMessage } from "../services/financial/homeMessage.js";
import { isSpendingAccount } from "../services/financial/ledger.js";
import { useStoredFlag } from "../hooks/useStoredFlag.js";
import { BudgetsOverview } from "../components/budgets/BudgetsPanel.jsx";
import { RemindersStack } from "../components/reminders/RemindersStack.jsx";
import { InstallAppCard } from "../components/pwa/InstallApp.jsx";
import { NotificationPrompt } from "../components/pwa/NotificationsPanel.jsx";
import { calculateFinancialHealth, getBalanceWithCarryover, getCreditCardDebt, getUpcomingCommitments, hasFinancialData } from "../services/financial/calculations.js";
import { getFinancialDataReadiness } from "../services/financial/readiness.js";
import { getMainInsight } from "../services/financial/insights.js";
import { fmtBs, fmtPct, fmtRango, parseDate } from "../services/financial/format.js";

const plural = (count, singular, multiple) => `${count} ${count === 1 ? singular : multiple}`;

export default function Inicio() {
  const state = useFinanceState();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const purchaseOpen = params.get("comprar") === "1";
  const readiness = getFinancialDataReadiness(state);
  const hasAccounts = state.accounts.some(isSpendingAccount);
  const showSummary = hasFinancialData(state);
  const [showDetails, setShowDetails] = useStoredFlag("copiloto-financiero:inicio-detalles");
  // Registrar sin salir de Inicio: el saldo y la mascota responden al guardar.
  const [registering, setRegistering] = useState(null);
  const [celebrate, setCelebrate] = useState(0);
  const message = hasAccounts ? getHomeMessage(state) : null;
  // Lo que ya dice el Copiloto (o la tarjeta de primeros pasos) no se repite como recordatorio.
  const quietReminders = !readiness.firstMovements.complete ? ["today", "inactive"] : message?.key === "hoy" ? ["today"] : [];
  const setPurchase = (open) => setParams(open ? { comprar: "1" } : {}, { replace: !open });
  // Desde xl: el saldo a todo el ancho y debajo dos columnas (ritmo y mes; próximos pagos y dólar).
  // El orden del código es el de lectura, así que en celular todo queda en una sola columna.
  return <div className="flex flex-col gap-5 md:gap-6 stagger">
    <CopilotGreeting state={state} hasAccounts={hasAccounts} />
    {hasAccounts ? <AvailableHero state={state} message={message} celebrate={celebrate} onRegister={() => setRegistering("gasto")} onPurchase={() => setPurchase(true)} /> : null}
    {hasAccounts ? <AccountsStrip accounts={state.accounts} currency={state.profile.currency} /> : null}
    <div className={`flex flex-col gap-5 md:gap-6 ${hasAccounts ? "xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:items-start" : ""}`}>
      <div className="flex min-w-0 flex-col gap-5 md:gap-6 empty:hidden">
        {hasAccounts ? <MonthPaceCard /> : null}
        <RemindersStack max={2} hide={quietReminders} />
        <NotificationPrompt />
        <InstallAppCard />
        {!hasAccounts ? <Card><h2 className="font-display text-lg font-semibold">Añade dónde guardas tu dinero</h2><p className="text-ink-soft text-sm mt-2">Necesitas al menos una cuenta de activo para calcular saldos y proyecciones.</p><Button className="mt-4" onClick={() => navigate("/cuentas")}>Añadir cuenta</Button></Card> : null}
        {hasAccounts && !readiness.firstMovements.complete ? <FirstMovementsCard progress={readiness.firstMovements} onRegister={setRegistering} /> : null}
        {showSummary ? <MonthSnapshot state={state} readiness={readiness} /> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-5 md:gap-6">
        {/* En pantallas angostas, los próximos pagos siguen dentro de los detalles. */}
        {hasAccounts && showSummary ? <div className="hidden xl:block"><UpcomingPayments state={state} /></div> : null}
        <DollarRatesCard aside={hasAccounts} />
      </div>
    </div>
    {/* El resto, plegado: Inicio muestra lo esencial y los detalles quedan a un toque. */}
    {hasAccounts ? <section aria-label="Más detalles">
      <button type="button" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails} aria-controls="inicio-detalles"
        className="w-full flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 py-2.5 min-h-[52px] text-sm font-medium transition hover:bg-paper-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <span className="text-left">{showDetails ? "Ocultar detalles" : "Ver más de tu mes"}<span className="block text-xs font-normal text-ink-soft">Presupuestos, salud financiera<span className="xl:hidden">, cierre del mes y próximos pagos</span><span className="hidden xl:inline"> y cierre del mes</span></span></span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-ink-soft motion-safe:transition-transform motion-safe:duration-300 ${showDetails ? "rotate-180" : ""}`} />
      </button>
      {showDetails ? <div id="inicio-detalles" className="tab-panel mt-5 flex flex-col gap-5 md:gap-6">
        <BudgetsOverview onOpen={(id) => navigate(id ? `/planes?tab=presupuestos&presupuesto=${encodeURIComponent(id)}` : "/planes?tab=presupuestos")} />
        {showSummary ? <FinancialSummary state={state} navigate={navigate} readiness={readiness} /> : null}
      </div> : null}
    </section> : null}
    <SectionGuide section="home" />
    <Modal open={Boolean(registering)} onClose={() => setRegistering(null)} title="Nuevo movimiento">{registering ? <TransactionForm key={registering} initialType={registering} onSuccess={() => { setRegistering(null); setCelebrate((count) => count + 1); }} /> : null}</Modal>
    <Modal open={purchaseOpen} onClose={() => setPurchase(false)} title="¿Puedo comprarlo?" size="lg"><PurchaseCheck onNavigate={() => setPurchase(false)} /></Modal>
  </div>;
}

// En celular el saludo y la fecha viven en el encabezado (AppShell); aquí solo queda el
// título para lectores de pantalla. Con cuentas, el Copiloto habla desde la tarjeta del saldo.
function CopilotGreeting({ state, hasAccounts }) {
  const today = new Date().toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" });
  const firstName = String(state.profile.name || "").trim().split(/\s+/)[0];
  return <header className={`flex flex-col gap-3 ${hasAccounts ? "max-md:sr-only" : ""}`}>
    <div className="sr-only md:not-sr-only">
      <p className="text-ink-soft text-sm first-letter:uppercase">{today}</p>
      <h1 className="font-display text-3xl font-semibold leading-tight">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
    </div>
    {!hasAccounts ? <div className="bot-bubble flex items-center gap-3 rounded-2xl bg-paper-raised px-3 py-2.5 ring-1 ring-line/70">
      <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-teal">
        <CopilotBot mood="idle" size={30} className="mt-1 w-[78%] h-auto" />
      </span>
      <p className="text-sm text-ink leading-snug">¡Hola! Empecemos por añadir dónde guardas tu dinero.</p>
    </div> : null}
  </header>;
}

// Tres cifras del mes (lista en pantallas angostas, para no partir montos), con variación frente al mismo tramo del mes anterior.
function MonthSnapshot({ state, readiness }) {
  const month = readiness.latestMonth;
  const comparison = readiness.comparison?.available ? readiness.comparison : null;
  const currency = state.profile.currency;
  // El balance parte del saldo con el que empezó el mes (ver getBalanceWithCarryover).
  const { balance, saldoAnterior, aAhorros } = getBalanceWithCarryover(state, month.start, month.end);
  const previousBalance = comparison ? getBalanceWithCarryover(state, comparison.previous.start, comparison.previous.end).balance : undefined;
  const cardDebt = getCreditCardDebt(state);
  const monthName = new Date().toLocaleDateString("es-BO", { month: "long" });
  const tiles = [
    { key: "ingresos", label: "Ingresos", value: month.ingresos, habitual: comparison?.current.ingresos, previous: comparison?.previous.ingresos, icon: ArrowDownLeft, goodWhenUp: true, tone: "text-teal bg-teal/10" },
    { key: "gastos", label: "Gastos", value: month.gastos, previous: comparison?.previous.gastos, icon: ArrowUpRight, goodWhenUp: false, tone: "text-ochre-ink bg-ochre/15" },
    { key: "balance", label: "Balance", value: balance, previous: previousBalance, icon: Scale, goodWhenUp: true, tone: balance < 0 ? "text-brick bg-brick/10" : "text-teal bg-teal/10" },
  ];
  return <section aria-label={`Resumen de ${monthName}`}>
    <div className="flex items-baseline justify-between gap-2 mb-2.5"><h2 className="font-display font-semibold text-lg first-letter:uppercase">{monthName}</h2>{comparison ? <span className="text-xs text-ink-soft">vs. {fmtRango(comparison.previous.start, comparison.previous.end)}</span> : <span className="text-xs text-ink-soft">Sin mes anterior para comparar</span>}</div>
    <div className="rounded-xl border border-line divide-y divide-line lg:grid lg:grid-cols-3 lg:gap-3 lg:border-0 lg:divide-y-0">
      {tiles.map((tile) => {
        // La variación de ingresos no cuenta saldos iniciales: no son un ingreso habitual.
        const change = tile.previous ? ((tile.habitual ?? tile.value) - tile.previous) / Math.abs(tile.previous) : null;
        const good = change == null ? null : (change >= 0) === tile.goodWhenUp;
        return <div key={tile.key} className="flex items-center gap-3 px-3.5 py-2.5 lg:block lg:rounded-xl lg:!border lg:border-line lg:bg-paper lg:p-4">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tile.tone}`}><tile.icon size={15} aria-hidden="true" /></span>
          <p className="text-sm lg:text-xs text-ink-soft lg:mt-2">{tile.label}</p>
          <p className="font-display font-semibold tabular-nums text-base lg:text-xl leading-tight whitespace-nowrap ml-auto lg:ml-0 lg:mt-0.5 order-last lg:order-none">{fmtBs(tile.value, currency)}</p>
          {change != null && Number.isFinite(change) && Math.abs(change) >= 0.005 ? <p className={`text-xs lg:mt-1 font-medium whitespace-nowrap tabular-nums ${good ? "text-teal" : "text-brick"}`}>{change >= 0 ? "↑" : "↓"} {fmtPct(Math.abs(change))}</p>
            : change != null && Number.isFinite(change) ? <p className="text-xs lg:mt-1 text-ink-soft whitespace-nowrap">Igual</p> : null}
        </div>;
      })}
    </div>
    {saldoAnterior || aAhorros || cardDebt ? <p className="mt-2 text-xs text-ink-soft tabular-nums">Balance = {fmtBs(saldoAnterior, currency)} de saldo anterior + ingresos − gastos{aAhorros > 0 ? ` − ${fmtBs(aAhorros, currency)} que pasaste a ahorros` : aAhorros < 0 ? ` + ${fmtBs(-aAhorros, currency)} que sacaste de ahorros` : ""}.{cardDebt > 0 ? ` Ya descuenta ${fmtBs(cardDebt, currency)} usados en tarjetas.` : ""}</p> : null}
  </section>;
}

function FirstMovementsCard({ progress, onRegister }) {
  const completed = Number(progress.hasIncome) + Number(progress.hasExpense);
  return <Card className="border-teal/40 bg-teal/[0.04]"><div className="grid lg:grid-cols-[1fr_auto] gap-5 items-center"><div>
    <h2 className="font-display text-xl font-semibold">Completa tus primeros movimientos</h2>
    <p className="text-sm text-ink-soft mt-1">Registrar ingresos y gastos reales permitirá calcular análisis y proyecciones fiables.</p>
    <div className="mt-4 max-w-md"><ProgressBar value={(completed / 2) * 100} /></div>
    <div className="mt-3 grid sm:grid-cols-2 gap-2 text-sm"><ProgressItem done={progress.hasIncome}>Registrar primer ingreso real</ProgressItem><ProgressItem done={progress.hasExpense}>Registrar primer gasto real</ProgressItem></div>
  </div><div className="flex flex-wrap lg:flex-col gap-2">
    {!progress.hasIncome ? <Button variant="secondary" onClick={() => onRegister("ingreso")}>Registrar ingreso</Button> : null}
    {!progress.hasExpense ? <Button variant="secondary" onClick={() => onRegister("gasto")}>Registrar gasto</Button> : null}
  </div></div></Card>;
}

function ProgressItem({ done, children }) { const Icon = done ? Check : Circle; return <span className={`flex items-center gap-2 ${done ? "text-teal" : "font-medium"}`}><Icon size={15} aria-hidden="true" />{children}</span>; }


function FinancialSummary({ state, navigate, readiness }) {
  const health = calculateFinancialHealth(state);
  const projection = readiness.monthEndProjection;
  const currency = state.profile.currency;
  return <div className="flex flex-col gap-5">
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Card title="Salud financiera" action={<CardLink to="/analisis">Detalle</CardLink>}>{!health.available ? <MissingState title="Aún no disponible" text={`Falta: ${health.missing.join(", ")}.`} onClick={() => navigate("/analisis?config=health")} /> : <><FinancialScoreGauge score={health.score} /><p className="text-sm text-ink-soft mt-3">{health.resumen}</p></>}</Card>
      <Card title="Cierre del mes" action={<CardLink to="/analisis">Cómo se calcula</CardLink>}>{!projection.available ? <MissingState title="Proyección aún no disponible" text={`Falta: ${projection.missing.join(", ")}.`} onClick={() => navigate("/analisis?config=projection")} /> : <><p className="text-xs text-ink-soft">Saldo proyectado</p><div className="font-display text-3xl font-semibold tabular-nums mt-0.5">{fmtBs(projection.end, currency)}</div><p className="text-ink-soft text-sm mt-2">{fmtRango(projection.startDate, projection.endDate)} · {plural(projection.days, "día", "días")}</p><p className="text-ink-soft text-xs mt-1">{projection.confidenceIssues?.length ? `Es aproximado: falta ${projection.confidenceIssues.slice(0, 2).join(" y ")}.` : "Es una estimación con tus movimientos y pagos registrados."}</p></>}</Card>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="xl:hidden"><UpcomingPayments state={state} /></div>
      <div className="xl:col-span-2"><Card title="Para tener en cuenta" action={<CardLink to="/analisis">Análisis</CardLink>}><InsightCard insight={getMainInsight(state)} /></Card></div>
    </div>
  </div>;
}

function UpcomingPayments({ state }) {
  const [showAll, setShowAll] = useState(false);
  const all = getUpcomingCommitments(state, 30);
  const commitments = showAll ? all : all.slice(0, 4);
  const total = all.reduce((sum, item) => sum + item.amount, 0);
  const currency = state.profile.currency;
  return <Card title="Próximos pagos" action={all.length ? <span className="text-xs text-ink-soft tabular-nums">{fmtBs(total, currency)} en 30 días</span> : null}>{commitments.length === 0 ? <p className="text-ink-soft text-sm">No hay pagos próximos registrados.</p> : <ul className="flex flex-col">{commitments.map((item) => {
    const date = parseDate(item.date);
    return <li key={`${item.id}-${item.date}`} className="flex items-center gap-3 py-2 border-b border-dotted border-line last:border-none text-sm">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paper-raised text-center leading-none"><span><span className="block font-display font-semibold text-sm">{date.getDate()}</span><span className="block text-[11px] uppercase text-ink-soft mt-0.5">{date.toLocaleDateString("es-BO", { month: "short" }).replace(".", "")}</span></span></span>
      <span className="flex-1 min-w-0 truncate">{item.name}</span>
      <span className="tabular-nums font-medium shrink-0">− {fmtBs(item.amount, currency)}</span>
    </li>;
  })}</ul>}
    {all.length > 4 ? <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className="mt-1 -mx-2 -mb-2 flex w-[calc(100%+1rem)] items-center justify-between rounded-lg px-2 min-h-[44px] text-sm font-medium text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{showAll ? "Ver menos" : `Ver los ${all.length} pagos`}<ChevronDown size={18} aria-hidden="true" className={showAll ? "rotate-180" : ""} /></button> : null}
  </Card>;
}

function CardLink({ to, children }) { return <Link to={to} className="-mr-2 -my-3 inline-flex items-center gap-0.5 rounded px-2 min-h-[44px] text-sm text-ochre-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{children}<ChevronRight size={15} aria-hidden="true" /></Link>; }

function MissingState({ title, text, onClick }) { return <div className="py-4"><p className="font-medium">{title}</p><p className="text-sm text-ink-soft mt-2">{text}</p><Button className="mt-4" size="sm" onClick={onClick}>Completar datos</Button></div>; }
