import React from "react";
import { fmtBs } from "../../services/financial/format.js";
import { fmtReading, isStale } from "../../services/market/dollarRates.js";

// Total en la moneda principal y de qué se compone. Lo que debes en tarjetas no se mezcla
// aquí: se ve en cada tarjeta y en Planes.
export function AccountsSummary({ total, spendable, savings, dollars, dollar, currency }) {
  const parts = [
    savings > 0 ? { key: "uso", label: "Para gastar", value: fmtBs(spendable, currency) } : null,
    savings > 0 ? { key: "ahorros", label: "En ahorros", value: fmtBs(savings, currency) } : null,
  ].filter(Boolean);
  return <section aria-labelledby="total-title" className="rounded-xl border border-line bg-paper-raised/50 p-5 md:flex md:items-center md:justify-between md:gap-10">
    <div>
      <h2 id="total-title" className="text-sm text-ink-soft">Total en tus cuentas</h2>
      <p className={`mt-0.5 whitespace-nowrap font-display text-[2rem] font-semibold leading-tight tabular-nums md:text-4xl ${total < 0 ? "text-brick" : "text-ink"}`}>{fmtBs(total, currency)}</p>
    </div>
    {parts.length || dollars.count ? <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-3 text-sm md:mt-0 md:min-w-[20rem] md:border-t-0 md:pt-0">
      {parts.map((part) => <div key={part.key} className="flex justify-between gap-6"><dt className="text-ink-soft">{part.label}</dt><dd className="font-semibold tabular-nums">{part.value}</dd></div>)}
      {dollars.count ? <div className="flex justify-between gap-6"><dt className="text-ink-soft">{parts.length ? "Del total, en dólares" : "En dólares"}</dt><dd className="font-semibold tabular-nums">{fmtBs(dollars.native, "USD")}</dd></div> : null}
      {dollars.count ? <DollarNote dollars={dollars} dollar={dollar} currency={currency} /> : null}
    </dl> : null}
  </section>;
}

function DollarNote({ dollars, dollar, currency }) {
  if (!dollar.rate) return <p className="text-xs text-ochre-ink">{dollar.status === "error" ? "No pudimos traer la cotización: tus dólares aún no están en el total." : "Buscando la cotización de hoy para sumar tus dólares."}</p>;
  const change = dollar.at && dollar.weekAgo ? Math.round(dollars.native * (dollar.rate - dollar.weekAgo) * 100) / 100 : 0;
  const old = !dollar.at || isStale(dollar.at);
  return <div className="text-xs text-ink-soft tabular-nums">
    <p className={old ? "text-ochre-ink" : ""}>1 dólar = {fmtBs(dollar.rate, currency)}, {dollar.at ? `lo que pagan los bancos (${fmtReading(dollar.at)})` : "el último cambio que registraste"}.</p>
    {Math.abs(change) >= 0.01 ? <p className="mt-0.5">En 7 días, el cambio {change > 0 ? "les sumó" : "les restó"} <strong className={change > 0 ? "text-teal" : "text-brick"}>{fmtBs(Math.abs(change), currency)}</strong>.</p> : null}
  </div>;
}
