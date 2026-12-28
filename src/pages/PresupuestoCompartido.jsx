import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, CalendarDays, ExternalLink, Lock } from "lucide-react";
import { ProgressBar } from "../components/ui/primitives.jsx";
import { SharedBudgetSkeleton } from "../components/SharedBudgetSkeleton.jsx";
import { SiteFooter } from "../components/SiteFooter.jsx";
import { fmtBs } from "../services/financial/format.js";
import { linkLabel } from "../services/financial/budgets.js";
import { fetchSharedBudget } from "../services/sharing/budgetShare.js";

const STATUS_COLOR = { ok: "rgb(var(--teal))", warning: "rgb(var(--ochre))", over: "rgb(var(--brick))" };
const statusOf = (spent, planned) => (planned > 0 ? (spent > planned ? "over" : spent >= planned * 0.8 ? "warning" : "ok") : spent > 0 ? "over" : "ok");

function formatRange(start, end) {
  const format = (value) => new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`));
  if (start && end) return `${format(start)} – ${format(end)}`;
  if (start) return `Desde ${format(start)}`;
  if (end) return `Hasta ${format(end)}`;
  return null;
}

// Página pública y de solo lectura de un presupuesto compartido.
export default function PresupuestoCompartido() {
  const { token } = useParams();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    // Un link privado no debe aparecer en buscadores.
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  useEffect(() => {
    let active = true;
    fetchSharedBudget(token)
      .then((budget) => { if (active) setState(budget ? { status: "ready", budget } : { status: "missing" }); })
      .catch((error) => { if (active) setState({ status: "error", message: error.message }); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (state.budget) document.title = `${state.budget.name} · Copiloto Financiero`;
    return () => { document.title = "Copiloto Financiero"; };
  }, [state.budget]);

  return <main className="min-h-screen bg-paper px-5 py-8 sm:py-12">
    <div className="mx-auto max-w-2xl animate-fade-in-up">
      <Link to="/login" className="inline-flex items-center gap-2 rounded font-display font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
        <img src="/favicon.svg" alt="" width="28" height="28" className="rounded-md" />Copiloto Financiero
      </Link>
      {state.status === "loading" ? <SharedBudgetSkeleton /> : null}
      {state.status === "missing" || state.status === "error" ? <div className="mt-10 rounded-lg border border-line p-6 text-center">
        <Lock size={28} className="mx-auto text-ink-soft" aria-hidden="true" />
        <h1 className="mt-3 font-display text-xl font-semibold">{state.status === "missing" ? "Este link ya no está disponible" : "No pudimos abrir el presupuesto"}</h1>
        <p className="mt-1 text-sm text-ink-soft">{state.status === "missing" ? "Quien lo compartió dejó de compartirlo o lo eliminó." : state.message}</p>
      </div> : null}
      {state.status === "ready" ? <SharedBudget budget={state.budget} /> : null}

      <section className="mt-10 rounded-xl bg-brand p-5 text-on-brand shadow-card">
        <p className="font-display text-lg font-semibold">Planifica tus propios presupuestos</p>
        <p className="mt-1 text-sm text-on-brand/85">Viajes, eventos y proyectos con sus partidas, tus gastos y tu dinero en un solo lugar. Gratis.</p>
        <Link to="/login" className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded bg-on-brand px-4 text-sm font-medium text-brand hover:bg-on-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand">
          Probar Copiloto Financiero<ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
      <SiteFooter className="mt-10" />
    </div>
  </main>;
}

export function SharedBudget({ budget }) {
  const currency = budget.currency || "BOB";
  const items = (budget.items || []).map((item) => ({ ...item, planned: Number(item.planned) || 0, spent: Number(item.spent) || 0 }));
  const planned = items.reduce((sum, item) => sum + item.planned, 0);
  const spent = Number(budget.spent) || 0;
  const range = formatRange(budget.startDate, budget.endDate);
  return <article className="mt-8">
    <p className="text-sm text-ink-soft">{budget.owner ? `${budget.owner} compartió su presupuesto` : "Presupuesto compartido"}{budget.status === "closed" ? " · cerrado" : ""}</p>
    <h1 className="mt-1 font-display text-3xl font-semibold leading-tight break-words">{budget.name}</h1>
    {range ? <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-soft"><CalendarDays size={15} aria-hidden="true" />{range}</p> : null}

    <section aria-label="Resumen" className="mt-6 rounded-lg border border-line p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm"><span className="font-display text-2xl font-semibold tabular-nums">{fmtBs(planned, currency)}</span> <span className="text-ink-soft">planificado</span></p>
        <p className="text-sm text-ink-soft tabular-nums">Gastado {fmtBs(spent, currency)}</p>
      </div>
      <ProgressBar value={Math.min(spent, planned)} max={planned || 1} color={STATUS_COLOR[statusOf(spent, planned)]} trackClassName="mt-3" />
    </section>

    <section aria-labelledby="partidas" className="mt-6">
      <h2 id="partidas" className="font-display text-lg font-semibold">Partidas</h2>
      <ul className="mt-2 divide-y divide-line/70 rounded-lg border border-line px-5">
        {items.map((item, index) => <li key={`${item.name}-${index}`} className="py-4">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 break-words font-medium">{item.name}</p>
            <p className="shrink-0 text-sm tabular-nums"><strong>{fmtBs(item.spent, currency)}</strong> <span className="text-ink-soft">/ {fmtBs(item.planned, currency)}</span></p>
          </div>
          <ProgressBar value={Math.min(item.spent, item.planned)} max={item.planned || 1} color={STATUS_COLOR[statusOf(item.spent, item.planned)]} trackClassName="mt-2" />
          {item.note ? <p className="mt-2 whitespace-pre-line break-words text-sm text-ink-soft">{item.note}</p> : null}
          {item.links?.length ? <div className="mt-2 flex flex-wrap gap-1.5">
            {item.links.filter((href) => /^https?:\/\//i.test(href)).map((href) => <a key={href} href={href} target="_blank" rel="noopener noreferrer nofollow ugc"
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-line px-3 text-sm text-teal hover:bg-teal/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
              <ExternalLink size={13} aria-hidden="true" />{linkLabel(href)}
            </a>)}
          </div> : null}
        </li>)}
      </ul>
    </section>
  </article>;
}
