import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Plus, ShoppingBag } from "lucide-react";
import { CopilotBot } from "../brand/CopilotBot.jsx";
import { useCountUp } from "../../hooks/useCountUp.js";
import { calculateAvailableMoney, getReserve } from "../../services/financial/calculations.js";
import { fmtBs } from "../../services/financial/format.js";

const heroRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand focus-visible:ring-offset-2 focus-visible:ring-offset-brand";

// Tarjeta del saldo: cuánto puedes gastar, qué parte del dinero ya está comprometida y
// el Copiloto asomado abajo con su mensaje. `celebrate` cambia al guardar un movimiento.
export function AvailableHero({ state, message, celebrate = 0, onRegister, onPurchase }) {
  const { totalBalance, committed, available } = calculateAvailableMoney(state);
  const currency = state.profile.currency;
  const animatedAvailable = useCountUp(available);
  // Los ahorros anotados a mano no están en una cuenta aparte: siguen dentro del disponible.
  const notedSavings = Math.min(getReserve(state).noted, Math.max(0, available));
  const free = totalBalance > 0 ? Math.max(0, Math.min(1, available / totalBalance)) : 0;

  return <section aria-labelledby="available-title" className="relative overflow-hidden rounded-2xl bg-brand text-on-brand shadow-card">
    <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-on-brand/[0.06] blur-2xl" />
    <div className="relative p-5 pb-7 md:p-7 md:pb-9 xl:flex xl:items-end xl:justify-between xl:gap-12">
      <div className="min-w-0 xl:max-w-xl xl:flex-1">
        <h2 id="available-title" className="text-sm text-on-brand/85">Disponible para gastar</h2>
        <p className={`mt-1 font-display text-[2.6rem] font-semibold leading-tight tabular-nums md:text-6xl ${available < 0 ? "text-[#F6C9BE]" : ""}`}>{fmtBs(animatedAvailable, currency)}</p>
        {committed > 0 && totalBalance > 0 ? <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-on-brand/25">
          <div className="hero-bar h-full rounded-full bg-on-brand motion-safe:transition-[width] motion-safe:duration-700" style={{ width: `${free * 100}%` }} />
        </div> : null}
        <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-on-brand/85 tabular-nums">
          <span className="whitespace-nowrap">de {fmtBs(totalBalance, currency)} en cuentas</span>
          <span className="whitespace-nowrap">{committed > 0 ? `${fmtBs(committed, currency)} comprometido en 30 días` : "Sin pagos en los próximos 30 días"}</span>
        </p>
        {notedSavings > 0 ? <p className="mt-1 text-sm text-on-brand/85 tabular-nums">Incluye {fmtBs(notedSavings, currency)} que anotaste como ahorro.</p> : null}
      </div>
      <div className="mt-5 flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3 xl:mt-0 xl:shrink-0 xl:flex-col xl:items-stretch xl:gap-1">
        <button type="button" onClick={onRegister} className={`w-full lg:w-auto lg:px-6 min-h-[52px] rounded-xl bg-honey text-on-honey text-base font-semibold inline-flex items-center justify-center gap-2 transition hover:bg-honey/90 active:scale-[0.98] ${heroRing}`}><Plus size={19} aria-hidden="true" />Registrar movimiento</button>
        <button type="button" onClick={onPurchase} className={`-mx-2 w-[calc(100%+1rem)] lg:mx-0 lg:w-auto inline-flex items-center gap-2.5 rounded-lg px-2 lg:px-3 min-h-[44px] text-left text-sm transition hover:bg-on-brand/10 ${heroRing}`}>
          <ShoppingBag size={17} aria-hidden="true" className="shrink-0 text-honey" />
          <span className="flex-1 min-w-0"><span className="font-medium">¿Puedo comprarlo?</span><span className="hidden sm:inline lg:hidden text-on-brand/85"> Evalúa una compra antes</span></span>
          <ChevronRight size={18} aria-hidden="true" className="text-on-brand/70" />
        </button>
      </div>
    </div>
    <CopilotBand message={message} celebrate={celebrate} onRegister={onRegister} />
  </section>;
}

// La mascota sube desde el borde, saluda una vez y luego solo parpadea; al guardar
// un movimiento da un salto. La clave reinicia la animación en cada registro.
function CopilotBand({ message, celebrate, onRegister }) {
  const [cheering, setCheering] = useState(false);
  useEffect(() => {
    if (!celebrate) return undefined;
    setCheering(true);
    const timer = setTimeout(() => setCheering(false), 3000);
    return () => clearTimeout(timer);
  }, [celebrate]);
  const action = cheering ? null : message.action;
  const actionClass = `-ml-2 self-start md:ml-0 md:-mr-2 md:self-center shrink-0 inline-flex items-center gap-0.5 rounded-lg px-2 min-h-[44px] text-sm font-semibold text-honey hover:bg-on-brand/10 ${heroRing}`;
  return <div className="relative flex items-center gap-3 bg-on-brand/[0.09] pl-4 pr-5 md:pl-6 md:pr-7">
    <span aria-hidden="true" className="-mt-6 h-[4.75rem] w-16 shrink-0 self-end overflow-hidden">
      <span key={celebrate} className={`bot-calm block ${celebrate ? "bot-cheer" : "bot-enter"}`}><CopilotBot mood={cheering ? "happy" : message.mood} size={64} className="mt-2" /></span>
    </span>
    <div className="flex min-w-0 flex-1 flex-col py-3 md:flex-row md:items-center md:gap-3 md:py-1">
    <p className="min-w-0 flex-1 text-sm leading-snug md:py-2">{cheering ? "¡Anotado! Tu disponible ya está al día." : message.text}</p>
    {!action ? null : action.type === "link"
      ? <Link to={action.to} className={actionClass}>{action.label}<ChevronRight size={16} aria-hidden="true" /></Link>
      : <button type="button" onClick={onRegister} className={actionClass}>{action.label}<ChevronRight size={16} aria-hidden="true" /></button>}
    </div>
  </div>;
}
