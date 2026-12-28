import React from "react";
import { useLocation } from "react-router-dom";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Card } from "./ui/primitives.jsx";

const PAGES = {
  "/analisis": { label: "Cargando tu análisis…", Body: AnalysisSkeleton },
  "/copiloto": { label: "Abriendo el Copiloto…", Body: ChatSkeleton },
};

// Se ve mientras se descarga una página diferida. Copia la forma y las alturas de la página
// real para que nada salte al llegar; lo que ya se sabe (títulos) se escribe de una vez.
export function PageSkeleton() {
  const { label, Body } = PAGES[useLocation().pathname] || { label: "Cargando la página…", Body: GenericSkeleton };
  return <div aria-busy="true"><p role="status" className="sr-only">{label}</p><div aria-hidden="true"><Body /></div></div>;
}

const Bone = ({ className }) => <div className={`skeleton ${className}`} />;
const Title = ({ children }) => <p className="font-display text-2xl font-semibold">{children}</p>;
const Rows = ({ count, className = "h-4" }) => <div>{Array.from({ length: count }, (_, index) => <div key={index} className="flex min-h-[44px] items-center justify-between gap-4 border-b border-line last:border-none"><Bone className={`${className} ${index % 2 ? "w-24" : "w-32"}`} /><Bone className={`${className} w-16`} /></div>)}</div>;

// Botón plegado al pie de la tarjeta ("Ver cómo se calcula").
const Fold = () => <div className="mt-3 flex min-h-[49px] items-center border-t border-line"><Bone className="h-4 w-44" /></div>;

// Mismo orden que Analisis.jsx, sin las tarjetas que la persona ocultó.
function AnalysisSkeleton() {
  const { hiddenAnalysisCards } = useFinanceState();
  const visible = (id) => !hiddenAnalysisCards.includes(id);
  const pair = [["month_comparison", "Frente al mes pasado"], ["outlook", "Lo que viene"]].filter(([id]) => visible(id));
  return <div className="flex flex-col gap-5">
    <div className="flex items-center justify-between gap-3"><Title>Análisis</Title><Bone className="h-11 w-32 sm:h-[34px]" /></div>
    {visible("inflows_outflows") ? <Card title="¿En qué se va tu dinero?" action={<Bone className="ml-3 h-11 w-28 shrink-0 sm:h-[38px]" />}>
      <div className="grid gap-2 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-center md:gap-10"><Bone className="h-12 sm:h-[42px]" /><Bone className="mx-auto my-1.5 h-5 w-32 md:ml-24" /></div>
      <div className="mt-5 grid items-start gap-5 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:gap-10">
        <div className="grid h-[272px] place-items-center"><div className="skeleton grid h-56 w-56 place-items-center !rounded-full"><div className="h-40 w-40 rounded-full bg-paper" /></div></div>
        <div><Rows count={6} /><Bone className="mb-3.5 mt-4 h-4 w-36 sm:mb-2.5 sm:mt-3.5" /></div>
      </div>
    </Card> : null}
    {pair.length ? <div className={`grid grid-cols-1 gap-5 [&>*]:min-w-0 ${pair.length > 1 ? "lg:grid-cols-2" : ""}`}>{pair.map(([id, title]) => <Card key={id} title={title}><Bone className="h-12 sm:h-[42px]" /><Bone className="mt-5 h-5 w-3/4" /><Bone className="mt-4 h-[210px]" /><Bone className="mt-3 h-4 w-40" />{id === "outlook" ? <Fold /> : null}</Card>)}</div> : null}
    {visible("income_statement") ? <Card title="Ingresos y gastos en el tiempo">
      <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,14rem)] md:items-center"><Bone className="h-12 sm:h-[42px]" /><Bone className="mx-auto my-1.5 h-5 w-24" /><Bone className="h-11 sm:h-[38px]" /></div>
      <Bone className="mt-4 h-[72px] w-3/4 sm:h-5" /><Bone className="mt-1 h-[230px]" /><Fold />
    </Card> : null}
  </div>;
}

function ChatSkeleton() {
  return <div className="flex flex-col gap-4">
    <Title>Copiloto</Title>
    <div className="flex flex-col items-center gap-5 pt-16"><Bone className="h-20 w-20 !rounded-full sm:h-24 sm:w-24" /><Bone className="h-6 w-40" /><Bone className="h-4 w-60" />
      <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">{[0, 1, 2, 3].map((item) => <Bone key={item} className="h-11 !rounded-xl" />)}</div>
    </div>
  </div>;
}

function GenericSkeleton() {
  return <div className="flex flex-col gap-5"><Bone className="h-8 w-56" /><Card><Bone className="h-5 w-40" /><div className="mt-3"><Rows count={4} /></div></Card></div>;
}
