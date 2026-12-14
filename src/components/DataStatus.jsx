import React, { useSyncExternalStore } from "react";
import { Check, Loader2, AlertCircle, X } from "lucide-react";
import { useFinanceMeta } from "../context/FinanceContext.jsx";

// Aviso con acción (p. ej. "Gasto guardado · Deshacer"). Un único aviso a la vez:
// el siguiente reemplaza al anterior.
let currentToast = null;
let toastTimer = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

export function showToast({ text, actionLabel, onAction, duration = 8000 }) {
  clearTimeout(toastTimer);
  const id = Date.now() + Math.random();
  currentToast = { id, text, actionLabel, onAction };
  notify();
  toastTimer = setTimeout(() => dismissToast(id), duration);
}

export function dismissToast(id) {
  if (!currentToast || (id && currentToast.id !== id)) return;
  clearTimeout(toastTimer);
  currentToast = null;
  notify();
}

function useToast() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => currentToast, () => null);
}

const shell = "fixed z-50 left-4 right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:left-auto md:bottom-auto md:top-4 md:right-4 md:max-w-sm flex items-center gap-2 rounded-lg border px-4 py-2 min-h-[48px] text-sm shadow-card animate-fade-in-up bg-paper-raised text-ink";

export function DataStatus() {
  const { status, message, clearMessage } = useFinanceMeta();
  const toast = useToast();
  const isProblem = status === "error" || status === "session_expired";

  // El aviso con acción tiene prioridad sobre "Guardando…/Guardado"; un error, sobre todo.
  if (toast && !isProblem) {
    return <div role="status" className={`${shell} border-line`}>
      <Check size={16} aria-hidden="true" className="shrink-0 text-teal" />
      <span className="flex-1 min-w-0">{toast.text}</span>
      {toast.actionLabel ? <button type="button" onClick={() => { dismissToast(toast.id); toast.onAction?.(); }}
        className="-my-1 shrink-0 rounded px-3 min-h-[40px] font-semibold text-teal hover:bg-teal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{toast.actionLabel}</button> : null}
      <button type="button" aria-label="Cerrar aviso" onClick={() => dismissToast(toast.id)}
        className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded text-ink-soft hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal"><X size={16} aria-hidden="true" /></button>
    </div>;
  }

  if (status === "idle") return null;
  const labels = { loading: "Cargando información…", saving: "Guardando…", saved: "Guardado", error: message || "No pudimos completar la operación.", session_expired: "Tu sesión venció. Vuelve a iniciar sesión." };
  const Icon = isProblem ? AlertCircle : status === "saved" ? Check : Loader2;
  // En móvil va sobre la barra inferior (no tapa el encabezado); en escritorio, arriba a la derecha.
  return <div role={isProblem ? "alert" : "status"} className={`${shell} ${isProblem ? "border-brick/50" : "border-line"}`}>
    <Icon size={16} aria-hidden="true" className={`shrink-0 ${status === "saving" || status === "loading" ? "animate-spin" : ""} ${status === "saved" ? "text-teal" : ""} ${isProblem ? "text-brick" : ""}`} />
    <span className="flex-1">{labels[status] || status}</span>
    {message ? <button type="button" aria-label="Cerrar mensaje" className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded text-ink-soft hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal" onClick={clearMessage}><X size={16} aria-hidden="true" /></button> : null}
  </div>;
}
