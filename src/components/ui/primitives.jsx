import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function Card({ children, className = "", title, action }) {
  return (
    <div className={`bg-paper border border-line rounded-lg p-5 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-3">
          {title && <h2 className="font-display font-semibold text-[1.05rem]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

export const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

// Botón solo-icono con área táctil de 44px en móvil (40px en escritorio).
export function IconButton({ label, tone = "neutral", className = "", children, ...props }) {
  const tones = { neutral: "hover:text-teal", danger: "hover:text-brick" };
  return (
    <button type="button" aria-label={label} title={label} className={`h-11 w-11 sm:h-10 sm:w-10 -my-1.5 inline-grid place-items-center rounded text-ink-soft hover:bg-paper-raised ${tones[tone]} shrink-0 ${focusRing} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Button({ children, variant = "primary", size = "md", className = "", ...props }) {
  const base = `inline-flex items-center justify-center gap-2 rounded font-medium transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${focusRing}`;
  // Alturas mínimas pensadas para dedo: 44px en móvil para todos los tamaños.
  const sizes = { sm: "text-xs px-3 py-2 min-h-[44px] sm:min-h-[34px]", md: "text-sm px-4 py-2 min-h-[44px] sm:min-h-[40px]", lg: "text-base px-5 py-2.5 min-h-[48px]" };
  const variants = {
    primary: "bg-ink text-paper hover:bg-ink/85",
    secondary: "bg-transparent text-ink border border-ink hover:bg-paper-raised",
    ghost: "bg-transparent text-ink-soft hover:text-ink underline",
    danger: "bg-brick text-paper hover:bg-brick/90",
  };
  return (
    <button type={props.type || "button"} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Modal({ open, onClose, title, children, size = "md" }) {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    const focusableSelector = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";
    // Foco inicial: el campo marcado con data-autofocus o el primero del contenido;
    // el botón de cerrar solo si el contenido no tiene nada enfocable.
    const firstField = "input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])";
    (dialog?.querySelector("[data-autofocus]") || bodyRef.current?.querySelector(firstField) || dialog?.querySelector(firstField))?.focus();
    // La página de fondo no se desplaza mientras la hoja está abierta.
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    function onKeyDown(event) {
      if (event.key === "Escape") onClose?.();
      if (event.key === "Tab") {
        const items = [...(dialog?.querySelectorAll(focusableSelector) || [])];
        if (!items.length) return;
        const first = items[0];
        const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); root.style.overflow = previousOverflow; previous?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  // Portal a <body>: un ancestro con transform/backdrop-filter (p. ej. el encabezado
  // fijo) atraparía al overlay `fixed` y lo recortaría.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in"
      // Tocar fuera de la hoja la cierra (salvo que onClose no exista, p. ej. durante una importación).
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`bg-paper w-full ${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"} rounded-t-2xl sm:rounded-lg border border-line shadow-card max-h-[90dvh] overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] animate-sheet-up sm:animate-pop-in`}>
        {/* Asa visual de la hoja inferior en móvil */}
        <div aria-hidden="true" className="sm:hidden mx-auto mt-2 h-1 w-10 rounded-full bg-line" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line sticky top-0 bg-paper z-10">
          <h2 id={titleId} className="font-display font-semibold text-[1.05rem]">{title}</h2>
          {onClose ? <IconButton onClick={onClose} label={`Cerrar ${title}`} className="-mr-2">
            <X size={18} aria-hidden="true" />
          </IconButton> : null}
        </div>
        <div ref={bodyRef} className="p-5">{children}</div>
      </div>
    </div>
  , document.body);
}

export function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-ink-soft text-xs">{label}</span>
      {children}
    </label>
  );
}

// 16px en móvil evita que iOS haga zoom al enfocar; 14px desde sm.
const inputClass =
  "font-sans text-base sm:text-sm px-3 py-2 min-h-[44px] sm:min-h-[38px] border border-line-strong rounded bg-paper-raised text-ink placeholder:text-ink-soft focus:outline-none focus:ring-2 focus:ring-teal focus:border-teal";

export function Input({ className = "", inputMode, ...props }) {
  // Montos: teclado numérico con separador decimal en móviles.
  const mode = inputMode || (props.type === "number" ? (String(props.step || "").includes(".") ? "decimal" : "numeric") : undefined);
  return <input className={`${inputClass} ${className}`} inputMode={mode} {...props} />;
}

export function Select({ children, className = "", ...props }) {
  return (
    <select className={`${inputClass} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function ProgressBar({ value, max = 100, color = "rgb(var(--teal))", trackClassName = "", label }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  // Arranca en 0 y se llena al montar: comunica avance sin bloquear la lectura.
  const [shown, setShown] = useState(0);
  useEffect(() => { const frame = requestAnimationFrame(() => setShown(pct)); return () => cancelAnimationFrame(frame); }, [pct]);
  return (
    <div className={`h-2 bg-paper-raised rounded-full overflow-hidden ${trackClassName}`} role={label ? "progressbar" : undefined} aria-label={label} aria-valuenow={label ? Math.round(pct) : undefined} aria-valuemin={label ? 0 : undefined} aria-valuemax={label ? 100 : undefined}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${shown}%`, background: color }} />
    </div>
  );
}

const badgeStyles = {
  danger: "bg-brick/10 text-brick",
  warning: "bg-ochre/15 text-ochre-ink",
  positive: "bg-teal/10 text-teal",
  neutral: "bg-paper-raised text-ink-soft",
};

export function Badge({ level = "neutral", children }) {
  return <span className={`inline-block text-xs px-2 py-1 rounded ${badgeStyles[level]}`}>{children}</span>;
}
