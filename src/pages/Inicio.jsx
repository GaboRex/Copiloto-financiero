import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarClock, Check, ChevronDown, ChevronRight, Circle, Minus, Plus, Scale, ShoppingBag, WalletCards } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Button, Card, Modal, ProgressBar } from "../components/ui/primitives.jsx";
import { PurchaseCheck } from "../components/finance/PurchaseCheck.jsx";
import { FinancialScoreGauge } from "../components/finance/FinancialScoreGauge.jsx";
import { InsightCard } from "../components/finance/cards.jsx";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { CopilotBot } from "../components/brand/CopilotBot.jsx";
import { MonthPaceCard } from "../components/finance/MonthPace.jsx";
import { getMonthPace } from "../services/financial/pace.js";
import { isRealUserTransaction } from "../services/financial/ledger.js";
import { useCountUp } from "../hooks/useCountUp.js";
import { BudgetsOverview } from "../components/budgets/BudgetsPanel.jsx";
import { RemindersStack } from "../components/reminders/RemindersStack.jsx";
import { InstallAppCard } from "../components/pwa/InstallApp.jsx";
import { NotificationPrompt } from "../components/pwa/NotificationsPanel.jsx";
import { calculateAvailableMoney, calculateFinancialHealth, getUpcomingCommitments, hasFinancialData } from "../services/financial/calculations.js";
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
  const hasAccounts = state.accounts.some((account) => account.type !== "tarjeta_credito");
  const showSummary = hasFinancialData(state);
  const [showDetails, setShowDetails] = useStoredFlag("copiloto-financiero:inicio-detalles");
  const setPurchase = (open) => setParams(open ? { comprar: "1" } : {}, { replace: !open });
  return <div className="flex flex-col gap-5 md:gap-6 stagger">
    <CopilotGreeting state={state} hasAccounts={hasAccounts} />
    {hasAccounts ? <AvailableHero state={state} navigate={navigate} onPurchase={() => setPurchase(true)} /> : null}
    {hasAccounts ? <MonthPaceCard /> : null}
    <RemindersStack max={2} />
    <NotificationPrompt />
    <InstallAppCard />
    {!hasAccounts ? <Card><p className="font-display text-lg font-semibold">Añade dónde guardas tu dinero</p><p className="text-ink-soft text-sm mt-2">Necesitas al menos una cuenta de activo para calcular saldos y proyecciones.</p><Button className="mt-4" onClick={() => navigate("/cuentas")}>Añadir cuenta</Button></Card> : null}
    {hasAccounts && !readiness.firstMovements.complete ? <FirstMovementsCard progress={readiness.firstMovements} navigate={navigate} /> : null}
    {showSummary ? <MonthSnapshot state={state} readiness={readiness} /> : null}
    {/* El resto, plegado: Inicio muestra lo esencial y los detalles quedan a un toque. */}
    {hasAccounts ? <section aria-label="Más detalles">
      <button type="button" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails} aria-controls="inicio-detalles"
        className="w-full flex items-center justify-between gap-3 rounded-xl border border-line bg-paper px-4 min-h-[52px] text-sm font-medium transition hover:bg-paper-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <span className="text-left">{showDetails ? "Ocultar detalles" : "Ver más de tu mes"}<span className="block text-xs font-normal text-ink-soft">Presupuestos, salud financiera, cierre del mes y próximos pagos</span></span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-ink-soft motion-safe:transition-transform motion-safe:duration-300 ${showDetails ? "rotate-180" : ""}`} />
      </button>
      {showDetails ? <div id="inicio-detalles" className="tab-panel mt-5 flex flex-col gap-5 md:gap-6">
        <BudgetsOverview onOpen={() => navigate("/planes?tab=presupuestos")} />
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
  if (pace.status === "riesgo" || pace.status === "excedido") return { mood: "thinking", text: "Este mes vas rápido con los gastos. Unos días tranquilos y lo equilibramos." };
  if (pace.status === "adelantado") return { mood: "idle", text: "Hubo gastos fuertes estos días, pero el mes aún se equilibra. Vamos con calma." };
  if (loggedToday) return { mood: "happy", text: `¡Bien! Ya registraste lo de hoy. Vas a buen ritmo este mes.` };
  return { mood: "happy", text: `Vas a buen ritmo: hoy puedes gastar unos ${fmtBs(pace.perDay, currency)} con tranquilidad.` };
}

function CopilotGreeting({ state, hasAccounts }) {
  const today = new Date().toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" });
  const message = copilotMessage(state, hasAccounts);
  const firstName = String(state.profile.name || "").trim().split(/\s+/)[0];
  return <header className="flex items-center gap-3 sm:gap-5">
    <div aria-hidden="true" className="relative grid h-[84px] w-[84px] sm:h-24 sm:w-24 shrink-0 place-items-center rounded-full bg-teal shadow-[0_14px_30px_-12px_rgba(31,92,86,0.55)] overflow-hidden">
      <div className="absolute inset-x-0 -top-1/3 h-2/3 rounded-full bg-white/10 blur-xl" />
      <CopilotBot mood={message.mood} size={70} className="relative mt-2 w-[70%] h-auto" />
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-ink-soft text-xs sm:text-sm first-letter:uppercase">{today}</p>
      <h1 className="font-display text-xl sm:text-2xl md:text-3xl font-semibold leading-tight">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
      <p className="bot-bubble relative mt-2 inline-block rounded-2xl rounded-tl-md bg-paper-raised px-3 py-2 text-sm text-ink ring-1 ring-line/70">{message.text}</p>
    </div>
  </header>;
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
}

const heroRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand focus-visible:ring-offset-2 focus-visible:ring-offset-brand";

function AvailableHero({ state, navigate, onPurchase }) {
  const { totalBalance, committed, available } = calculateAvailableMoney(state);
  const currency = state.profile.currency;
  const animatedAvailable = useCountUp(available);
  return <section aria-labelledby="available-title" className="relative overflow-hidden rounded-2xl bg-brand text-on-brand p-5 md:p-7 shadow-card">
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
    <div className="relative mt-3 flex flex-wrap gap-2 text-xs">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-on-brand/10 px-2.5 py-1 tabular-nums"><WalletCards size={13} aria-hidden="true" />{fmtBs(totalBalance, currency)} en cuentas</span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-on-brand/10 px-2.5 py-1 tabular-nums"><CalendarClock size={13} aria-hidden="true" />{fmtBs(committed, currency)} comprometido en 30 días</span>
    </div>
    <div className="relative grid grid-cols-3 gap-2 mt-5">
      <button onClick={() => navigate("/movimientos?nuevo=gasto")} className={`min-h-[48px] rounded-lg bg-on-brand text-brand font-semibold inline-flex items-center justify-center gap-2 transition hover:bg-on-brand/90 active:scale-[0.98] ${heroRing}`}><Minus size={18} aria-hidden="true" />Gasto</button>
      <button onClick={() => navigate("/movimientos?nuevo=ingreso")} className={`min-h-[48px] rounded-lg border border-on-brand/50 text-on-brand font-semibold inline-flex items-center justify-center gap-2 transition hover:bg-on-brand/10 active:scale-[0.98] ${heroRing}`}><Plus size={18} aria-hidden="true" />Ingreso</button>
      <button onClick={() => navigate("/movimientos?nuevo=traspaso")} className={`min-h-[48px] rounded-lg border border-on-brand/50 text-on-brand font-semibold inline-flex items-center justify-center gap-2 transition hover:bg-on-brand/10 active:scale-[0.98] ${heroRing}`}><ArrowLeftRight size={17} aria-hidden="true" />Traspaso</button>
    </div>
    <button onClick={onPurchase} className={`relative mt-3 w-full inline-flex items-center gap-3 rounded-lg bg-on-brand/10 px-3 py-2.5 text-left transition hover:bg-on-brand/15 ${heroRing}`}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-on-brand/15"><ShoppingBag size={16} aria-hidden="true" /></span>
      <span className="flex-1 min-w-0"><span className="block text-sm font-semibold">¿Puedo comprarlo?</span><span className="block text-xs text-on-brand/75">Evalúa una compra antes de hacerla</span></span>
      <ChevronRight size={18} aria-hidden="true" className="text-on-brand/75" />
    </button>
  </section>;
}

// Tres cifras del mes, con variación frente al mismo tramo del mes anterior.
function MonthSnapshot({ state, readiness }) {
  const month = readiness.latestMonth;
  const comparison = readiness.comparison?.available ? readiness.comparison : null;
  const currency = state.profile.currency;
  const monthName = new Date().toLocaleDateString("es-BO", { month: "long" });
  const tiles = [
    { key: "ingresos", label: "Ingresos", value: month.ingresos, previous: comparison?.previous.ingresos, icon: ArrowDownLeft, goodWhenUp: true, tone: "text-teal bg-teal/10" },
    { key: "gastos", label: "Gastos", value: month.gastos, previous: comparison?.previous.gastos, icon: ArrowUpRight, goodWhenUp: false, tone: "text-ochre-ink bg-ochre/15" },
    { key: "balance", label: "Balance", value: month.balanceNeto, previous: comparison?.previous.balanceNeto, icon: Scale, goodWhenUp: true, tone: month.balanceNeto < 0 ? "text-brick bg-brick/10" : "text-teal bg-teal/10" },
  ];
  return <section aria-label={`Resumen de ${monthName}`}>
    <div className="flex items-baseline justify-between gap-2 mb-2.5"><h2 className="font-display font-semibold text-lg first-letter:uppercase">{monthName}</h2>{comparison ? <span className="text-xs text-ink-soft">vs. {fmtRango(comparison.previous.start, comparison.previous.end)}</span> : null}</div>
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((tile) => {
        const change = tile.previous ? (tile.value - tile.previous) / Math.abs(tile.previous) : null;
        const good = change == null ? null : (change >= 0) === tile.goodWhenUp;
        return <div key={tile.key} className="rounded-xl border border-line bg-paper p-3 sm:p-4 transition duration-200 hover:shadow-card">
          <span className={`grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full ${tile.tone}`}><tile.icon size={15} aria-hidden="true" /></span>
          <p className="text-xs text-ink-soft mt-2">{tile.label}</p>
          <p className="font-display font-semibold tabular-nums text-sm sm:text-xl leading-tight mt-0.5 break-words">{fmtBs(tile.value, currency)}</p>
          {change != null && Number.isFinite(change) && Math.abs(change) >= 0.005 ? <p className={`text-[11px] sm:text-xs mt-1 font-medium tabular-nums ${good ? "text-teal" : "text-brick"}`}>{change >= 0 ? "↑" : "↓"} {fmtPct(Math.abs(change))}</p> : null}
        </div>;
      })}
    </div>
  </section>;
}

function FirstMovementsCard({ progress, navigate }) {
  const completed = Number(progress.hasIncome) + Number(progress.hasExpense);
  return <Card className="border-teal/40 bg-teal/[0.04]"><div className="grid lg:grid-cols-[1fr_auto] gap-5 items-center"><div>
    <p className="font-display text-xl font-semibold">Completa tus primeros movimientos</p>
    <p className="text-sm text-ink-soft mt-1">Registrar ingresos y gastos reales permitirá calcular análisis, proyecciones e insights fiables.</p>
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
  const commitments = getUpcomingCommitments(state, 30).slice(0, 4);
  const projection = readiness.monthEndProjection;
  const currency = state.profile.currency;
  return <div className="flex flex-col gap-5">
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Card title="Salud financiera" action={<CardLink to="/analisis">Detalle</CardLink>}>{!health.available ? <MissingState title="Aún no disponible" text={`Falta: ${health.missing.join(", ")}.`} onClick={() => navigate("/analisis?config=health")} /> : <><FinancialScoreGauge score={health.score} /><p className="text-sm text-ink-soft mt-3">{health.resumen}</p></>}</Card>
      <Card title="Cierre del mes" action={<CardLink to="/analisis">Fórmula</CardLink>}>{!projection.available ? <MissingState title="Proyección aún no disponible" text={`Falta: ${projection.missing.join(", ")}.`} onClick={() => navigate("/analisis?config=projection")} /> : <><p className="text-xs text-ink-soft">Saldo proyectado</p><div className="font-display text-3xl font-semibold tabular-nums mt-0.5">{fmtBs(projection.end, currency)}</div><p className="text-ink-soft text-sm mt-2">{fmtRango(projection.startDate, projection.endDate)} · {plural(projection.days, "día", "días")} · confianza {projection.confidence}</p></>}</Card>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <Card title="Próximos pagos">{commitments.length === 0 ? <p className="text-ink-soft text-sm">No hay pagos próximos registrados.</p> : <ul className="flex flex-col">{commitments.map((item) => {
        const date = parseDate(item.date);
        return <li key={`${item.id}-${item.date}`} className="flex items-center gap-3 py-2 border-b border-dotted border-line last:border-none text-sm">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-paper-raised text-center leading-none"><span><span className="block font-display font-semibold text-sm">{date.getDate()}</span><span className="block text-[10px] uppercase text-ink-soft mt-0.5">{date.toLocaleDateString("es-BO", { month: "short" }).replace(".", "")}</span></span></span>
          <span className="flex-1 min-w-0 truncate">{item.name}</span>
          <span className="tabular-nums font-medium shrink-0">− {fmtBs(item.amount, currency)}</span>
        </li>;
      })}</ul>}</Card>
      <Card title="Para tener en cuenta" action={<CardLink to="/analisis">Análisis</CardLink>}><InsightCard insight={getMainInsight(state)} /></Card>
    </div>
  </div>;
}

function CardLink({ to, children }) { return <Link to={to} className="-mr-2 inline-flex items-center gap-0.5 rounded px-2 min-h-[36px] text-sm text-ochre-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{children}<ChevronRight size={15} aria-hidden="true" /></Link>; }

function MissingState({ title, text, onClick }) { return <div className="py-4"><p className="font-medium">{title}</p><p className="text-sm text-ink-soft mt-2">{text}</p><Button className="mt-4" size="sm" onClick={onClick}>Completar datos</Button></div>; }
