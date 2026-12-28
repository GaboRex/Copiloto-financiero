import React from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { CHAT_HEIGHT } from "../layout/chatHeight.js";
import { Card } from "./ui/primitives.jsx";

const PAGES = {
  "/": { label: "Cargando tu información…", Body: HomeSkeleton },
  "/movimientos": { label: "Cargando tus movimientos…", Body: MovementsSkeleton },
  "/importar": { label: "Abriendo el importador…", Body: ImportSkeleton },
  "/cuentas": { label: "Cargando tus cuentas…", Body: AccountsSkeleton },
  "/planes": { label: "Cargando tus planes…", Body: PlansSkeleton },
  "/analisis": { label: "Cargando tu análisis…", Body: AnalysisSkeleton },
  "/flujo-de-dinero": { label: "Cargando tu análisis…", Body: AnalysisSkeleton },
  "/copiloto": { label: "Abriendo el Copiloto…", Body: ChatSkeleton },
  "/configuracion": { label: "Cargando tu configuración…", Body: SettingsSkeleton },
};

// Se ve mientras llegan los datos o se descarga una página diferida. Copia la forma y las alturas
// de la página real para que nada salte al llegar; lo que ya se sabe (títulos) se escribe de una vez.
// Si cambias el diseño de una página, cambia aquí su esqueleto. Una ruta sin entrada lleva a Inicio.
export function PageSkeleton() {
  const path = useLocation().pathname.replace(/(.)\/+$/, "$1");
  const { label, Body } = PAGES[path] || PAGES["/"];
  return <div aria-busy="true"><p role="status" className="sr-only">{label}</p><div aria-hidden="true"><Body /></div></div>;
}

export const Bone = ({ className }) => <div className={`skeleton ${className}`} />;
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
      <div className="grid gap-2 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-center md:gap-10"><Bone className="h-12 sm:h-[42px]" /><Bone className="mx-auto my-1.5 h-5 w-32 lg:ml-24" /></div>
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

// Fila con ícono: movimientos, cuentas y próximos pagos.
const IconRow = ({ className = "", icon = "h-9 w-9 !rounded-full", detail = true, wide }) => <div className={`flex items-center gap-3 border-b border-line/70 last:border-none ${className}`}>
  <Bone className={`shrink-0 ${icon}`} /><div className="min-w-0 flex-1"><Bone className={`h-4 ${wide ? "w-3/5" : "w-2/5"} max-w-[11rem]`} />{detail ? <Bone className="mt-2 h-3 w-1/2 max-w-[8rem]" /> : null}</div><Bone className="h-4 w-20 shrink-0" />
</div>;

// Hueso sobre el verde de la tarjeta del saldo, donde el gris del papel no se distingue.
const HeroBone = ({ className }) => <div className={`rounded-md bg-on-brand/15 motion-safe:animate-pulse ${className}`} />;

function HomeSkeleton() {
  return <div className="flex flex-col gap-5 md:gap-6">
    <div className="hidden md:block"><Bone className="h-5 w-40" /><Bone className="mt-1 h-[33px] w-72" /></div>
    <div className="overflow-hidden rounded-2xl bg-brand shadow-card">
      <div className="p-5 pb-7 md:p-7 md:pb-9 xl:flex xl:items-end xl:justify-between xl:gap-12">
        <div className="xl:max-w-xl xl:flex-1">
          <p className="text-sm text-on-brand/85">Disponible para gastar</p>
          <HeroBone className="mt-3 h-9 w-52 md:h-14 md:w-80" /><HeroBone className="mt-5 h-2 !rounded-full md:mt-4" />
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-between"><HeroBone className="h-4 w-40" /><HeroBone className="h-4 w-52" /></div>
        </div>
        <div className="mt-5 flex flex-col gap-2 lg:flex-row lg:items-center xl:mt-0 xl:flex-col xl:items-stretch xl:gap-1"><HeroBone className="h-[52px] !rounded-xl lg:w-56" /><div className="flex min-h-[44px] items-center"><HeroBone className="h-4 w-36" /></div></div>
      </div>
      <div className="flex h-16 items-center gap-3 bg-on-brand/[0.09] px-5 md:h-[52px] md:px-7"><HeroBone className="h-9 w-9 shrink-0 !rounded-full" /><HeroBone className="h-4 w-3/5 max-w-sm" /></div>
    </div>
    <div>
      <p className="flex min-h-[44px] items-center font-display text-lg font-semibold">Tus cuentas</p>
      <div className="-mx-4 flex gap-2.5 overflow-hidden px-4 pt-0.5 md:mx-0 md:grid md:grid-cols-3 md:gap-3 md:p-0">{[0, 1, 2].map((item) => <div key={item} className="min-w-[9.5rem] flex-1 rounded-xl border border-line p-3 md:min-w-0">
        <div className="flex h-7 items-center gap-2"><Bone className="h-7 w-7 shrink-0 !rounded-full" /><Bone className="h-4 w-16" /></div><Bone className="mt-2.5 h-3 w-10" /><Bone className="mt-1.5 h-5 w-24" />
      </div>)}</div>
    </div>
    <div className="flex flex-col gap-5 md:gap-6 xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:items-start">
      <div className="rounded-xl border border-line p-4 sm:p-5"><div className="flex items-center justify-between"><p className="font-display text-lg font-semibold">Ritmo del mes</p><Bone className="h-6 w-20 !rounded-full" /></div><Bone className="mt-3 h-4 w-4/5" /><Bone className="mt-10 h-3 !rounded-full" /><Bone className="mt-3 h-3 w-1/2" /><Bone className="mt-5 h-4 w-3/5" /><Bone className="mb-1 mt-6 h-4 w-32" /></div>
      <Card title="Próximos pagos">{[0, 1, 2].map((item) => <IconRow key={item} className="py-2" icon="h-10 w-10 !rounded-lg" detail={false} wide={item === 0} />)}<Bone className="mb-1 mt-5 h-4 w-28" /></Card>
    </div>
  </div>;
}

function MovementsSkeleton() {
  return <div className="flex flex-col gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><Title>Movimientos</Title><div className="flex flex-wrap gap-2">{["w-[92px]", "w-[114px]", "w-[96px]", "w-[146px]"].map((width) => <Bone key={width} className={`h-11 sm:h-[34px] ${width}`} />)}</div></div>
    <Card className="!p-4 sm:!p-5">
      <div className="flex gap-2 sm:hidden"><Bone className="h-11 flex-1" /><Bone className="h-11 w-24" /></div>
      <div className="hidden grid-cols-4 gap-3 sm:grid">{[0, 1, 2, 3].map((item) => <div key={item}><Bone className="h-3 w-16" /><Bone className="mt-2 h-[38px]" /></div>)}</div>
    </Card>
    <Card className="!py-2">{[1, 2, 2, 1].map((count, day) => <div key={day} className="mt-2 first:mt-0">
      <div className="-mx-5 flex items-center justify-between border-b border-line/70 px-5 py-2.5"><Bone className="h-3 w-28" /><Bone className="h-3 w-16" /></div>
      {Array.from({ length: count }, (_, index) => <IconRow key={index} className="py-2.5" wide={(day + index) % 2 === 0} />)}
    </div>)}</Card>
  </div>;
}

function ImportSkeleton() {
  return <div className="flex flex-col gap-5">
    <div><div className="flex min-h-[40px] items-center"><Bone className="h-4 w-28" /></div><Title>Importar extracto</Title></div>
    <Card className="flex flex-col items-center gap-4 py-8">
      <Bone className="h-14 w-14 !rounded-full" /><div className="flex w-full flex-col items-center"><Bone className="h-7 w-56" /><Bone className="mt-2.5 h-4 w-full max-w-sm" /><Bone className="mt-1.5 h-4 w-40" /></div>
      <div className="flex gap-2">{["w-20", "w-12", "w-12"].map((width, index) => <Bone key={index} className={`h-6 ${width}`} />)}</div><Bone className="h-12 w-32" /><Bone className="my-2.5 h-3 w-64 max-w-full sm:my-0.5" />
    </Card>
  </div>;
}

function AccountsSkeleton() {
  return <div className="flex flex-col gap-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><Title>Cuentas</Title><div className="flex gap-2"><Bone className="h-11 w-[100px] sm:h-[34px]" /><Bone className="h-11 w-[128px] sm:h-[34px]" /></div></div>
    <div className="rounded-xl border border-line bg-paper-raised/50 p-5"><p className="text-sm text-ink-soft">Total en tus cuentas</p><div className="mt-0.5 flex h-10 items-center md:h-[45px]"><div className="h-8 w-48 rounded-md bg-line/60 motion-safe:animate-pulse md:h-9 md:w-60" /></div></div>
    <div className="grid items-start gap-6 lg:grid-cols-2">{[["Para el día a día", 3], ["Tarjetas de crédito", 1]].map(([title, count]) => <div key={title}>
      {/* Los grupos dependen de cada persona: solo el primero lleva título. */}
      {count > 1 ? <p className="font-display text-lg font-semibold">{title}</p> : <div className="flex h-7 items-center"><Bone className="h-5 w-40" /></div>}
      <div className="mt-2 rounded-xl border border-line">{Array.from({ length: count }, (_, index) => <IconRow key={index} className="min-h-[68px] px-3 sm:px-4" wide={index === 2} />)}</div>
    </div>)}</div>
  </div>;
}

function PlansSkeleton() {
  return <div className="flex flex-col gap-5">
    <Title>Planes</Title>
    <div className="grid grid-cols-3 rounded-xl bg-paper-raised p-1 sm:max-w-xl">{[0, 1, 2].map((item) => <div key={item} className="flex min-h-[52px] items-center justify-center sm:min-h-[44px]"><div className="h-4 w-16 rounded-md bg-line/70 motion-safe:animate-pulse sm:w-24" /></div>)}</div>
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1"><Bone className="h-7 w-36" /><Bone className="mt-2 h-4 w-full max-w-xs" /></div><Bone className="h-11 w-20 shrink-0 sm:h-[34px]" /></div>
      <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((item) => <div key={item} className="rounded-lg border border-line p-4"><div className="flex justify-between"><Bone className="h-5 w-36" /><Bone className="h-6 w-16" /></div><Bone className="mt-2 h-3 w-44 max-w-full" /><Bone className="mt-6 h-6 w-40" /><Bone className="mt-3 h-2 !rounded-full" /><Bone className="mt-3 h-3 w-24" /></div>)}</div>
    </div>
  </div>;
}

function SettingsSkeleton() {
  return <div className="flex max-w-md flex-col gap-5">
    <Title>Configuración</Title>
    <Card title="Perfil" action={<Bone className="h-11 w-16 sm:h-[34px]" />}>{["w-16", "w-10", "w-36", "w-44"].map((width) => <div key={width} className="flex min-h-[34px] items-center justify-between gap-4 border-b border-dotted border-line last:border-none"><Bone className="h-4 w-28" /><Bone className={`h-4 ${width}`} /></div>)}</Card>
    <Card title="Cuentas y saldos"><Bone className="h-4 w-full" /><Bone className="mt-1.5 h-4 w-2/5" /><Bone className="mt-4 h-4 w-32" /></Card>
    <Card title="Categorías"><Bone className="h-4 w-full" /><Bone className="mt-1.5 h-4 w-1/2" /><Bone className="mt-4 h-12" /><div className="mt-3">{[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="flex min-h-[44px] items-center gap-3 border-b border-dotted border-line last:border-none"><Bone className="h-2.5 w-2.5 !rounded-full" /><Bone className={`h-4 ${item % 2 ? "w-24" : "w-32"}`} /><Bone className="ml-auto h-4 w-20" /></div>)}</div></Card>
  </div>;
}

function ChatSkeleton() {
  // Con cuenta, el encabezado lleva además el interruptor de IA.
  const { user } = useAuth();
  return <div className={`flex flex-col ${CHAT_HEIGHT}`}>
    <div className="flex items-center justify-between gap-2 pb-3"><Title>Copiloto</Title><div className="flex items-center gap-3">{user ? <Bone className="h-10 w-28 !rounded-full" /> : null}<Bone className="mr-2.5 h-6 w-6 !rounded-full" /></div></div>
    <div className="-mx-4 flex min-h-0 flex-1 flex-col overflow-hidden border-y border-line sm:mx-0 sm:rounded-2xl sm:border sm:shadow-card">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-4 sm:px-5"><div className="my-auto flex flex-col items-center gap-4 sm:gap-5">
        <Bone className="h-20 w-20 shrink-0 !rounded-full sm:h-24 sm:w-24" /><div className="flex flex-col items-center"><Bone className="h-7 w-36" /><Bone className="mt-2 h-4 w-64 max-w-full" /></div>
        <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">{[0, 1, 2, 3, 4, 5].map((item) => <Bone key={item} className="h-11 !rounded-xl" />)}</div>
      </div></div>
      <div className="border-t border-line px-3 pb-2 pt-2.5 sm:px-4"><Bone className="h-[54px] !rounded-3xl" /><Bone className="mx-1 mb-0.5 mt-2 h-3 w-4/5 max-w-sm" /></div>
    </div>
  </div>;
}
