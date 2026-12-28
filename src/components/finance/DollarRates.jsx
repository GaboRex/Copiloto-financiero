import React, { useState } from "react";
import { ChevronDown, CircleDollarSign } from "lucide-react";
import { useDollarRates } from "../../hooks/useDollarRates.js";
import { bestRates, fmtReading, isStale, joinBankNames, SOURCE_URL } from "../../services/market/dollarRates.js";
import { fmtBs } from "../../services/financial/format.js";
import { Button } from "../ui/primitives.jsx";

// Cotización del dólar: primero dónde conviene comprar y vender; la tabla de
// todos los bancos queda a un toque. `aside`: va en una columna de desktop.
export function DollarRatesCard({ aside = false }) {
  const { rates, status, refresh } = useDollarRates();
  const [open, setOpen] = useState(false);

  return <section aria-labelledby="dollar-title" aria-busy={status === "loading"} className="rounded-xl border border-line bg-paper p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 id="dollar-title" className="flex items-center gap-2 font-display text-lg font-semibold"><CircleDollarSign size={18} aria-hidden="true" className="text-teal" />Dólar en bancos</h2>
      {rates ? <p className={`text-xs tabular-nums ${isStale(rates.at) ? "font-medium text-ochre-ink" : "text-ink-soft"}`}>{isStale(rates.at) ? "Sin datos nuevos desde: " : "Actualizado "}{fmtReading(rates.at)}</p> : null}
    </div>
    {rates ? <RatesBody aside={aside} rates={rates} open={open} onToggle={() => setOpen(!open)} />
      : status === "error" ? <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">No pudimos traer la cotización. Revisa tu conexión e inténtalo de nuevo.</p>
        <Button size="sm" variant="secondary" onClick={refresh}>Reintentar</Button>
      </div>
      : <RatesSkeleton aside={aside} />}
  </section>;
}

// Mismas filas y alturas que RatesBody, para que la tarjeta no crezca al llegar los datos.
function RatesSkeleton({ aside }) {
  return <div role="status"><span className="sr-only">Cargando la cotización del dólar</span><div aria-hidden="true">
    <div className={`mt-3 md:grid md:grid-cols-2 md:gap-x-8 ${aside ? "xl:block" : ""}`}>{["h-[49px] md:h-[57px]", "h-[53px]"].map((height) => <div key={height} className={`flex items-center justify-between gap-3 border-b border-dotted border-line ${height}`}><div><div className="skeleton h-3 w-40" /><div className="skeleton mt-2 h-4 w-28" /></div><div className="skeleton h-5 w-20" /></div>)}</div>
    <div className="skeleton mt-3 h-3 w-full max-w-xs" /><div className="skeleton mt-1.5 h-3 w-32 xl:hidden" /><div className="mt-2.5 flex h-11 items-center"><div className="skeleton h-4 w-44" /></div>
  </div></div>;
}

function RatesBody({ aside, rates, open, onToggle }) {
  const { toBuy, toSell } = bestRates(rates.banks);
  return <>
    <dl className={`mt-3 md:grid md:grid-cols-2 md:gap-x-8 ${aside ? "xl:block" : ""}`}>
      <BestRow label="Más barato para comprar" best={toBuy} main />
      <BestRow label="Donde más te pagan si vendes" best={toSell} />
    </dl>
    <p className="mt-2 text-xs text-ink-soft tabular-nums">
      {rates.official != null ? <span className="whitespace-nowrap">Oficial BCB: {fmtBs(rates.official)}</span> : null}
      {rates.official != null && rates.parallel ? " · " : null}
      {rates.parallel ? <span className="whitespace-nowrap">Paralelo: {fmtBs(rates.parallel.sell)}</span> : null}
      {rates.official != null || rates.parallel ? " · " : null}
      <span className="whitespace-nowrap">Fuente: <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="-my-3 inline-block rounded py-3 text-ochre-ink underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">dolar_tracking</a></span>
    </p>

    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="dollar-banks"
      className="mt-2 -mx-2 w-[calc(100%+1rem)] flex items-center justify-between gap-3 rounded-lg px-2 min-h-[44px] text-sm font-medium text-teal transition-colors hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
      {open ? "Ocultar bancos" : rates.banks.length === 1 ? "Ver el banco disponible" : `Comparar los ${rates.banks.length} bancos`}
      <ChevronDown size={18} aria-hidden="true" className={`shrink-0 motion-safe:transition-transform motion-safe:duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
    <div id="dollar-banks" hidden={!open}>
      {open ? <div className="tab-panel">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">Precio del dólar por banco, del más barato al más caro para comprar</caption>
          <thead><tr className="border-b border-line text-xs text-ink-soft">
            <th scope="col" className="py-2 pl-0 text-left font-medium">Banco</th>
            <th scope="col" className="py-2 pl-3 pr-0 text-right font-medium whitespace-nowrap">Compras a</th>
            <th scope="col" className="py-2 pl-3 pr-0 text-right font-medium whitespace-nowrap">Vendes a</th>
          </tr></thead>
          <tbody>{rates.banks.map((bank) => <tr key={bank.name} className="border-b border-dotted border-line last:border-none">
            <th scope="row" className="py-2.5 pl-0 text-left font-normal">{bank.name}</th>
            <RateCell value={bank.sell} best={bank.sell === toBuy.rate} />
            <RateCell value={bank.buy} best={bank.buy === toSell.rate} />
          </tr>)}</tbody>
        </table>
        {rates.missing.length ? <p className="mt-2 text-xs text-ink-soft">Sin dato en esta lectura: {rates.missing.join(", ")}.</p> : null}
        <p className="mt-2 text-xs text-ink-soft">La fuente es un proyecto independiente y puede tener errores: confirma con tu banco antes de operar.</p>
      </div> : null}
    </div>
  </>;
}

function BestRow({ label, best, main = false }) {
  return <div className="flex items-end justify-between gap-3 border-b border-dotted border-line py-2 first:pt-0 md:first:pt-2">
    <dt className="min-w-0 text-xs text-ink-soft">{label}<span className={`block text-ink ${main ? "text-base font-semibold" : "text-sm font-medium"}`}>{joinBankNames(best.names)}</span></dt>
    <dd className={`shrink-0 tabular-nums ${main ? "font-display text-lg font-semibold leading-tight text-teal" : "text-sm font-semibold"}`}>{fmtBs(best.rate)}</dd>
  </div>;
}

function RateCell({ value, best }) {
  return <td className={`py-2.5 pl-3 pr-0 text-right whitespace-nowrap ${best ? "font-semibold text-teal" : ""}`}>{fmtBs(value)}{best ? <span className="sr-only"> (mejor precio)</span> : null}</td>;
}
