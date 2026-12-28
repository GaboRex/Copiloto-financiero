import React from "react";
import { Bone } from "./PageSkeleton.jsx";

// Forma del presupuesto compartido (PresupuestoCompartido.jsx) mientras llega.
export function SharedBudgetSkeleton() {
  return <div aria-busy="true"><p role="status" className="sr-only">Cargando presupuesto…</p><div aria-hidden="true" className="mt-8">
    <Bone className="h-4 w-56 max-w-full" /><Bone className="mt-2.5 h-8 w-4/5 max-w-sm" /><Bone className="mt-3 h-4 w-40" />
    <div className="mt-6 rounded-lg border border-line p-5"><div className="flex flex-wrap items-end justify-between gap-2"><Bone className="h-8 w-52" /><Bone className="h-4 w-28" /></div><Bone className="mt-3 h-2 !rounded-full" /></div>
    <p className="mt-6 font-display text-lg font-semibold">Partidas</p>
    <div className="mt-2 divide-y divide-line/70 rounded-lg border border-line px-5">{["w-32", "w-24", "w-36"].map((width) => <div key={width} className="py-4"><div className="flex h-6 items-center justify-between gap-3"><Bone className={`h-4 ${width}`} /><Bone className="h-4 w-28" /></div><Bone className="mt-2 h-2 !rounded-full" /></div>)}</div>
  </div></div>;
}
