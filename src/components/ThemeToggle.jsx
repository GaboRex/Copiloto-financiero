import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../theme/theme.js";
import { Card } from "./ui/primitives.jsx";

// Botón rápido (encabezado y barra lateral): alterna claro ↔ oscuro.
export function ThemeToggleButton({ className = "" }) {
  const theme = useTheme();
  const dark = theme.resolved === "dark";
  const label = dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro";
  return <button type="button" onClick={theme.toggle} aria-label={label} title={label}
    className={`relative h-10 w-10 grid place-items-center rounded text-ink-soft hover:text-ink hover:bg-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${className}`}>
    <Sun size={19} aria-hidden="true" className={`absolute transition-all duration-300 ${dark ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100"}`} />
    <Moon size={19} aria-hidden="true" className={`absolute transition-all duration-300 ${dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0"}`} />
  </button>;
}

const OPTIONS = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Automático", icon: Monitor },
];

// Configuración: selector de tres opciones.
export function AppearanceCard() {
  const theme = useTheme();
  return <Card title="Apariencia">
    <p className="text-sm text-ink-soft mb-3">Elige cómo se ve la app. «Automático» sigue el modo de tu dispositivo.</p>
    <div role="radiogroup" aria-label="Tema de la app" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = theme.preference === value;
        return <button key={value} type="button" role="radio" aria-checked={active} onClick={() => theme.setPreference(value)}
          className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${active ? "border-teal bg-teal/10 text-teal font-medium" : "border-line text-ink-soft hover:border-line-strong hover:text-ink"}`}>
          <Icon size={18} aria-hidden="true" />{label}
        </button>;
      })}
    </div>
  </Card>;
}
