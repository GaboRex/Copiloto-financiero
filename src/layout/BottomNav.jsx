import React from "react";
import { NavLink } from "react-router-dom";
import { MOBILE_NAV } from "./navConfig.js";

export function BottomNav() {
  return (
    <nav
      aria-label="Navegación principal"
      className="md:hidden fixed bottom-0 inset-x-0 bg-paper/95 backdrop-blur border-t border-line flex items-end z-40 pb-[env(safe-area-inset-bottom)]"
    >
      {MOBILE_NAV.map(({ to, label, icon: Icon, end }) => to === "/" ? (
        // Inicio: botón central elevado.
        <NavLink key={to} to={to} end={end} className="group relative flex flex-1 min-w-0 min-h-[56px] flex-col items-center justify-end gap-1 pb-1.5 text-[0.7rem] leading-none focus-visible:outline-none">
          {({ isActive }) => (
            <>
              <span className={`-mt-6 grid h-14 w-14 place-items-center rounded-full border-4 border-paper shadow-card transition-all duration-200 group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-teal ${isActive ? "bg-brand text-on-brand" : "bg-paper-raised text-ink-soft"}`}>
                <Icon size={22} aria-hidden="true" strokeWidth={isActive ? 2.25 : 1.9} />
              </span>
              <span className={isActive ? "text-teal font-medium" : "text-ink-soft"}>{label}</span>
            </>
          )}
        </NavLink>
      ) : (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `relative flex flex-1 min-w-0 min-h-[56px] flex-col items-center justify-center gap-1 px-0.5 text-[0.7rem] leading-none focus-visible:outline-none focus-visible:bg-paper-raised ${isActive ? "text-teal font-medium" : "text-ink-soft"}`
          }
        >
          {({ isActive }) => (
            <>
              {/* Indicador superior: el estado activo no depende solo del color. */}
              <span aria-hidden="true" className={`absolute top-0 h-0.5 rounded-full transition-all duration-300 ${isActive ? "w-8 bg-teal" : "w-0 bg-transparent"}`} />
              <Icon size={20} aria-hidden="true" strokeWidth={isActive ? 2.25 : 1.75} className={`transition-transform duration-200 ${isActive ? "-translate-y-px scale-110" : ""}`} />
              <span className="truncate w-full text-center">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
