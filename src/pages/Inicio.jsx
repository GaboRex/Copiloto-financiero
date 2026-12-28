import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, Circle, Plus, Scale, ShoppingBag } from "lucide-react";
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
import { getMonthPace } from "../services/financial/pace.js";
import { isRealUserTransaction, isSpendingAccount } from "../services/financial/ledger.js";
import { useCountUp } from "../hooks/useCountUp.js";
import { BudgetsOverview } from "../components/budgets/BudgetsPanel.jsx";
import { RemindersStack } from "../components/reminders/RemindersStack.jsx";
import { InstallAppCard } from "../components/pwa/InstallApp.jsx";
import { NotificationPrompt } from "../components/pwa/NotificationsPanel.jsx";
import { calculateAvailableMoney, calculateFinancialHealth, getBalanceWithCarryover, getReserve, getUpcomingCommitments, hasFinancialData } from "../services/financial/calculations.js";
import { getFinancialDataReadiness } from "../services/financial/readiness.js";
import { getMainInsight } from "../services/financial/insights.js";
import { fmtBs, fmtPct, fmtRango, localDateString, parseDate } from "../services/financial/format.js";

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
  const setPurchase = (open) => setParams(open ? { comprar: "1" } : {}, { replace: !open });
  const showPace = hasAccounts && getMonthPace(state).available;
  // Con los primeros pasos pendientes, la columna izquierda es más larga: el dólar pasa a la derecha.
  const dollarAside = hasAccounts && !readiness.firstMovements.complete;
  // Desde xl, dos columnas: dinero, mes y dólar a la izquierda; ritmo y próximos pagos a la derecha.
  // El orden del código es el de lectura, así que en celular todo queda en una sola columna.
  return <div className="flex flex-col gap-5 md:gap-6 stagger">
    <CopilotGreeting state={state} hasAccounts={hasAccounts} />
    <div className={`flex flex-col gap-5 md:gap-6 ${hasAccounts ? "xl:grid xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]" : ""}`}>
      {hasAccounts ? <AvailableHero state={state} navigate={navigate} onPurchase={() => setPurchase(true)} /> : null}
      {showPace ? <MonthPaceCard /> : null}
      <div className="flex min-w-0 flex-col gap-5 md:gap-6 xl:col-start-1">
        <RemindersStack max={2} />
        <NotificationPrompt />
        <InstallAppCard />
        {!hasAccounts ? <Card><p className="font-display text-lg font-semibold">Añade dónde guardas tu dinero</p><p className="text-ink-soft text-sm mt-2">Necesitas al menos una cuenta de activo para calcular saldos y proyecciones.</p><Button className="mt-4" onClick={() => navigate("/cuentas")}>Añadir cuenta</Button></Card> : null}
        {hasAccounts && !readiness.firstMovements.complete ? <FirstMovementsCard progress={readiness.firstMovements} navigate={navigate} /> : null}
        {showSummary ? <MonthSnapshot state={state} readiness={readiness} /> : null}
        {dollarAside ? null : <DollarRatesCard />}
      </div>
      {hasAccounts ? <div className={`flex min-w-0 flex-col gap-5 md:gap-6 empty:hidden xl:col-start-2 ${showPace ? "" : "xl:row-start-1 xl:row-span-2"} ${dollarAside ? "" : "max-xl:hidden"}`}>
        {/* En pantallas angostas, los próximos pagos siguen dentro de los detalles. */}
        {showSummary ? <div className="hidden xl:block"><UpcomingPayments state={state} /></div> : null}
        {dollarAside ? <DollarRatesCard aside /> : null}
      </div> : null}
    </div>
    {/* El resto, plegado: Inicio muestra lo esencial y los detalles quedan a un toque. */}
    {hasAccounts ? <section aria-label="Más detalles">
      <button type="button" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails} aria-controls="inicio-detalles"
        className="w-full flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 min-h-[52px] text-sm font-medium transition hover:bg-paper-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <span className="text-left">{showDetails ? "Ocultar detalles" : "Ver más de tu mes"}<span className="block text-xs font-normal text-ink-soft">Presupuestos, salud financiera<span className="xl:hidden">, cierre del mes y próximos pagos</span><span className="hidden xl:inline"> y cierre del mes</span></span></span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-ink-soft motion-safe:transition-transform motion-safe:duration-300 ${showDetails ? "rotate-180" : ""}`} />
      </button>
      {showDetails ? <div id="inicio-detalles" className="tab-panel mt-5 flex flex-col gap-5 md:gap-6">
        <BudgetsOverview onOpen={(id) => navigate(id ? `/planes?tab=presupuestos&presupuesto=${encodeURIComponent(id)}` : "/planes?tab=presupuestos")} />
        {showSummary ? <FinancialSummary state={state} navigate={navigate} readiness={readiness} /> : null}
      </div> : null}
    </section> : null}
    <SectionGuide section="home" />
    <Modal open={purchaseOpen} onClose={() => setPurchase(false)} title="¿Puedo comprarlo?" size="lg"><PurchaseCheck onNavigate={() => setPurchase(false)} /></Modal>
  </div>;
}

// Preferencia por persona en este navegador (si el almacenamiento falla, solo no se recuerda).
function useStoredFlag(key) {
  const [value, setValue] = useState(() => { try { return localStorage.getItem(key) === "1"; } catch { return false; } });
  const update = (next) => { setValue(next); try { localStorage.setItem(key, next ? "1" : "0"); } catch { /* sin almacenamiento */ } };
  return [value, update];
}

// Saludo con la mascota: una sola frase útil según el momento, en vez de más cifras.
function copilotMessage(state, hasAccounts) {
  if (!hasAccounts) return { mood: "idle", text: "¡Hola! Empecemos por añadir dónde guardas tu dinero." };
  const todayIso = localDateString();
  const loggedToday = state.transactions.some((transaction) => String(transaction.date).slice(0, 10) === todayIso
    && (isRealUserTransaction(transaction) || transaction.type === "transferencia"));
  const { available } = calculateAvailableMoney(state);
  const pace = getMonthPace(state);
  const now = new Date();
  const currency = state.profile.currency;
  if (available < 0) return { mood: "thinking", text: "Ojo: lo que tienes comprometido supera tu saldo. Revisemos tus pagos." };
  if (now.getHours() >= 19 && !loggedToday) return { mood: "thinking", text: "¿Anotaste lo de hoy? Te toma un minuto." };
  if (pace.status === "excedido") return { mood: "thinking", text: "Ya usaste lo planeado para el día a día. Revisa en Movimientos en qué se fue y ajusta tu plan." };
  if (pace.status === "riesgo") return { mood: "thinking", text: `Vas rápido este mes: para llegar bien, gasta unos ${fmtBs(pace.perDay, currency)} por día.` };
  if (pace.status === "adelantado") return { mood: "idle", text: "Hubo gastos fuertes estos días, pero el mes aún se equilibra. Vamos con calma." };
  if (loggedToday) return { mood: "happy", text: `¡Bien! Ya registraste lo de hoy. Vas a buen ritmo este mes.` };
  return { mood: "happy", text: `Vas a buen ritmo: hoy puedes gastar unos ${fmtBs(pace.perDay, currency)} con tranquilidad.` };
}

// En celular el saludo y la fecha viven en el encabezado (AppShell); aquí solo
// queda el título para lectores de pantalla y una franja breve del Copiloto.
function CopilotGreeting({ state, hasAccounts }) {
  const today = new Date().toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" });
  const message = copilotMessage(state, hasAccounts);
  const firstName = String(state.profile.name || "").trim().split(/\s+/)[0];
  return <header className="flex flex-col gap-3">
    <div className="sr-only md:not-sr-only">
      <p className="text-ink-soft text-sm first-letter:uppercase">{today}</p>
      <h1 className="font-display text-3xl font-semibold leading-tight">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
    </div>
    <div className="bot-bubble flex items-center gap-3 rounded-2xl bg-paper-raised px-3 py-2.5 ring-1 ring-line/70">
      <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-teal">
        <CopilotBot mood={message.mood} size={30} className="mt-1 w-[78%] h-auto" />
      </span>
      <p className="text-sm text-ink leading-snug">{message.text}</p>
    </div>
  </header>;
}

const heroRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand focus-visible:ring-offset-2 focus-visible:ring-offset-brand";

function AvailableHero({ state, navigate, onPurchase }) {
  const { totalBalance, committed, available } = calculateAvailableMoney(state);
  const currency = state.profile.currency;
  const animatedAvailable = useCountUp(available);
  // Los ahorros anotados a mano no están en una cuenta aparte: siguen dentro del disponible.
  const notedSavings = Math.min(getReserve(state).noted, Math.max(0, available));
  return <section aria-labelledby="available-title" className="relative flex flex-col overflow-hidden rounded-2xl bg-brand text-on-brand p-5 md:p-7 shadow-card">
    {/* Decoración: halos y anillos suaves. */}
    <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-on-brand/[0.06] blur-2xl" />
    <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-on-brand/10" />
    <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-full border border-on-brand/10" />
    <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-12 h-56 w-56 rounded-full bg-ochre/25 blur-3xl" />
    <div className="relative flex items-start justify-between gap-3">
      <h2 id="available-title" className="text-sm text-on-brand/80">Disponible para gastar</h2>
      <button onClick={() => navigate("/cuentas")} aria-label="Ver y editar cuentas" className={`-mt-2 -mr-2 inline-flex items-center gap-0.5 rounded px-2 min-h-[40px] text-sm text-on-brand/80 hover:text-on-brand hover:bg-on-brand/10 ${heroRing}`}>Cuentas<ChevronRight size={16} aria-hidden="true" /></button>
    </div>
    <p className={`relative font-display text-[2.6rem] leading-tight md:text-6xl font-semibold tabular-nums mt-1 ${available < 0 ? "text-[#F6C9BE]" : ""}`}>{fmtBs(animatedAvailable, currency)}</p>
    <p className="relative mt-1 text-sm text-on-brand/80 tabular-nums"><span className="whitespace-nowrap">de {fmtBs(totalBalance, currency)} en cuentas</span> · <span className="whitespace-nowrap">{fmtBs(committed, currency)} comprometido en 30 días</span>{notedSavings > 0 ? <> · <span>incluye {fmtBs(notedSavings, currency)} que anotaste como ahorro</span></> : null}</p>
    <div className="relative mt-auto pt-5 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-3">
    <button onClick={() => navigate("/movimientos?nuevo=gasto")} className={`w-full lg:w-auto lg:px-6 min-h-[52px] rounded-xl bg-honey text-on-honey text-base font-semibold inline-flex items-center justify-center gap-2 transition hover:bg-honey/90 active:scale-[0.98] ${heroRing}`}><Plus size={19} aria-hidden="true" />Registrar movimiento</button>
    <button onClick={onPurchase} className={`-mx-2 w-[calc(100%+1rem)] lg:mx-0 lg:w-auto inline-flex items-center gap-2.5 rounded-lg px-2 lg:px-3 min-h-[44px] text-left text-sm transition hover:bg-on-brand/10 ${heroRing}`}>
      <ShoppingBag size={17} aria-hidden="true" className="shrink-0 text-honey" />
      <span className="flex-1 min-w-0"><span className="font-medium">¿Puedo comprarlo?</span><span className="hidden sm:inline lg:hidden text-on-brand/70"> Evalúa una compra antes</span></span>
      <ChevronRight size={18} aria-hidden="true" className="text-on-brand/70" />
    </button>
    </div>
  </section>;
}

// Tres cifras del mes (lista en pantallas angostas, para no partir montos), con variación frente al mismo tramo del mes anterior.
function MonthSnapshot({ state, readiness }) {
  const month = readiness.latestMonth;
  const comparison = readiness.comparison?.available ? readiness.comparison : null;
  const currency = state.profile.currency;
  // El balance parte del saldo con el que empezó el mes (ver getBalanceWithCarryover).
  const { balance, saldoAnterior, aAhorros } = getBalanceWithCarryover(state, month.start, month.end);
  const previousBalance = comparison ? getBalanceWithCarryover(state, comparison.previous.start, comparison.previous.end).balance : undefined;
  const monthName = new Date().toLocaleDateString("es-BO", { month: "long" });
  const tiles = [
    { key: "ingresos", label: "Ingresos", value: month.ingresos, habitual: comparison?.current.ingresos, previous: comparison?.previous.ingresos, icon: ArrowDownLeft, goodWhenUp: true, tone: "text-teal bg-teal/10" },
    { key: "gastos", label: "Gastos", value: month.gastos, previous: comparison?.previous.gastos, icon: ArrowUpRight, goodWhenUp: false, tone: "text-ochre-ink bg-ochre/15" },
    { key: "balance", label: "Balance", value: balance, previous: previousBalance, icon: Scale, goodWhenUp: true, tone: balance < 0 ? "text-brick bg-brick/10" : "text-teal bg-teal/10" },
  ];
  return <section aria-label={`Resumen de ${monthName}`}>
    <div className="flex items-baseline justify-between gap-2 mb-2.5"><h2 className="font-display font-semibold text-lg first-letter:uppercase">{monthName}</h2>{comparison ? <span className="text-xs text-ink-soft">vs. {fmtRango(comparison.previous.start, comparison.previous.end)}</span> : null}</div>
    <div className="rounded-xl border border-line divide-y divide-line lg:grid lg:grid-cols-3 lg:gap-3 lg:border-0 lg:divide-y-0">
      {tiles.map((tile) => {
        // La variación de ingresos no cuenta saldos iniciales: no son un ingreso habitual.
        const change = tile.previous ? ((tile.habitual ?? tile.value) - tile.previous) / Math.abs(tile.previous) : null;
        const good = change == null ? null : (change >= 0) === tile.goodWhenUp;
        return <div key={tile.key} className="flex items-center gap-3 px-3.5 py-2.5 lg:block lg:rounded-xl lg:!border lg:border-line lg:bg-paper lg:p-4">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tile.tone}`}><tile.icon size={15} aria-hidden="true" /></span>
          <p className="text-sm lg:text-xs text-ink-soft lg:mt-2">{tile.label}</p>
          <p className="font-display font-semibold tabular-nums text-base lg:text-xl leading-tight whitespace-nowrap ml-auto lg:ml-0 lg:mt-0.5 order-last lg:order-none">{fmtBs(tile.value, currency)}</p>
          {change != null && Number.isFinite(change) && Math.abs(change) >= 0.005 ? <p className={`text-xs lg:mt-1 font-medium whitespace-nowrap tabular-nums ${good ? "text-teal" : "text-brick"}`}>{change >= 0 ? "↑" : "↓"} {fmtPct(Math.abs(change))}</p> : null}
        </div>;
      })}
    </div>
    {saldoAnterior || aAhorros ? <p className="mt-2 text-xs text-ink-soft tabular-nums">Balance = {fmtBs(saldoAnterior, currency)} de saldo anterior + ingresos − gastos{aAhorros > 0 ? ` − ${fmtBs(aAhorros, currency)} que pasaste a ahorros` : aAhorros < 0 ? ` + ${fmtBs(-aAhorros, currency)} que sacaste de ahorros` : ""}.</p> : null}
  </section>;
}

function FirstMovementsCard({ progress, navigate }) {
  const completed = Number(progress.hasIncome) + Number(progress.hasExpense);
  return <Card className="border-teal/40 bg-teal/[0.04]"><div className="grid lg:grid-cols-[1fr_auto] gap-5 items-center"><div>
    <p className="font-display text-xl font-semibold">Completa tus primeros movimientos</p>
    <p className="text-sm text-ink-soft mt-1">Registrar ingresos y gastos reales permitirá calcular análisis y proyecciones fiables.</p>
    <div className="mt-4 max-w-md"><ProgressBar value={(completed / 2) * 100} /></div>
    <div className="mt-3 grid sm:grid-cols-2 gap-2 text-sm"><ProgressItem done={progress.hasIncome}>Registrar primer ingreso real</ProgressItem><ProgressItem done={progress.hasExpense}>Registrar primer gasto real</ProgressItem></div>
  </div><div className="flex flex-wrap lg:flex-col gap-2">
    {!progress.hasIncome ? <Button onClick={() => navigate("/movimientos?nuevo=ingreso")}>Registrar ingreso</Button> : null}
    {!progress.hasExpense ? <Button onClick={() => navigate("/movimientos?nuevo=gasto")} variant={progress.hasIncome ? "primary" : "secondary"}>Registrar gasto</Button> : null}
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
      <Card title="Cierre del mes" action={<CardLink to="/analisis">Fórmula</CardLink>}>{!projection.available ? <MissingState title="Proyección aún no disponible" text={`Falta: ${projection.missing.join(", ")}.`} onClick={() => navigate("/analisis?config=projection")} /> : <><p className="text-xs text-ink-soft">Saldo proyectado</p><div className="font-display text-3xl font-semibold tabular-nums mt-0.5">{fmtBs(projection.end, currency)}</div><p className="text-ink-soft text-sm mt-2">{fmtRango(projection.startDate, projection.endDate)} · {plural(projection.days, "día", "días")} · confianza {projection.confidence}</p></>}</Card>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div className="xl:hidden"><UpcomingPayments state={state} /></div>
      <div className="xl:col-span-2"><Card title="Para tener en cuenta" action={<CardLink to="/analisis">Análisis</CardLink>}><InsightCard insight={getMainInsight(state)} /></Card></div>
    </div>
  </div>;
}

function UpcomingPayments({ state }) {
  const commitments = getUpcomingCommitments(state, 30).slice(0, 4);
  const currency = state.profile.currency;
  return <Card title="Próximos pagos">{commitments.length === 0 ? <p className="text-ink-soft text-sm">No hay pagos próximos registrados.</p> : <ul className="flex flex-col">{commitments.map((item) => {
    const date = parseDate(item.date);
    return <li key={`${item.id}-${item.date}`} className="flex items-center gap-3 py-2 border-b border-dotted border-line last:border-none text-sm">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paper-raised text-center leading-none"><span><span className="block font-display font-semibold text-sm">{date.getDate()}</span><span className="block text-[11px] uppercase text-ink-soft mt-0.5">{date.toLocaleDateString("es-BO", { month: "short" }).replace(".", "")}</span></span></span>
      <span className="flex-1 min-w-0 truncate">{item.name}</span>
      <span className="tabular-nums font-medium shrink-0">− {fmtBs(item.amount, currency)}</span>
    </li>;
  })}</ul>}</Card>;
}

function CardLink({ to, children }) { return <Link to={to} className="-mr-2 inline-flex items-center gap-0.5 rounded px-2 min-h-[44px] text-sm text-ochre-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{children}<ChevronRight size={15} aria-hidden="true" /></Link>; }

function MissingState({ title, text, onClick }) { return <div className="py-4"><p className="font-medium">{title}</p><p className="text-sm text-ink-soft mt-2">{text}</p><Button className="mt-4" size="sm" onClick={onClick}>Completar datos</Button></div>; }
