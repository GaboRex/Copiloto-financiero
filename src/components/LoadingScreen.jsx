import React from "react";

// Páginas fuera del marco de la app (acceso, privacidad, presupuesto compartido) mientras se
// descargan. Dura un instante y cada una es distinta: solo la marca, sin fingir contenido.
// `text`: además, qué se está esperando.
export function LoadingScreen({ text }) {
  return <main className="grid min-h-[100dvh] place-items-center bg-paper p-5" aria-busy="true"><div className="flex flex-col items-center gap-4 text-center">
    <img src="/favicon.svg" alt="" width="56" height="56" className="rounded-xl motion-safe:animate-pulse" />
    <p role="status" className={text ? "text-ink-soft" : "sr-only"}>{text || "Cargando…"}</p>
  </div></main>;
}
