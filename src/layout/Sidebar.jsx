import React from "react";
import { NavLink } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { MAIN_NAV, SECONDARY_NAV } from "./navConfig.js";
import { SidebarAccount } from "../components/UserMenu.jsx";
import { ThemeToggleButton } from "../components/ThemeToggle.jsx";

const itemClass = (collapsed) =>
  `flex items-center gap-3 rounded text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${collapsed ? "h-11 w-11 mx-auto justify-center" : "px-3 py-2"}`;

function Item({ to, label, icon: Icon, end, collapsed }) {
  return (
    <NavLink
      to={to}
      end={end}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        `${itemClass(collapsed)} ${
          isActive ? "bg-paper-raised text-ink font-medium" : "text-ink-soft hover:text-ink hover:bg-paper-raised/60"
        }`
      }
    >
      <Icon size={collapsed ? 20 : 17} aria-hidden="true" className="shrink-0" />
      <span className={collapsed ? "sr-only" : ""}>{label}</span>
    </NavLink>
  );
}

// Oculto (`collapsed`), el menú queda como una franja de íconos: se puede seguir
// navegando y el mismo botón lo vuelve a mostrar. La cuenta se ve al mostrarlo.
export function Sidebar({ collapsed = false, loading = false, onToggle }) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside id="menu-lateral" className={`hidden md:flex md:flex-col shrink-0 border-r border-line py-6 gap-6 sticky top-0 h-screen overflow-y-auto overflow-x-hidden motion-safe:transition-[width] motion-safe:duration-200 ${collapsed ? "w-[4.5rem] px-2" : "w-60 px-3"}`}>
      <div className={collapsed ? "flex flex-col items-center gap-3" : "pl-3 flex items-center gap-3"}>
        <img src="/favicon.svg" alt="" width="36" height="36" className="rounded-lg shrink-0" />
        {collapsed ? null : <div className="flex-1">
          <div className="font-display font-semibold text-lg leading-tight">Copiloto</div>
          <div className="font-display font-semibold text-lg leading-tight text-teal">Financiero</div>
        </div>}
        <ThemeToggleButton />
      </div>
      <nav aria-label="Navegación principal" className="flex flex-col gap-1">
        {MAIN_NAV.map((item) => (
          <Item key={item.to} {...item} collapsed={collapsed} />
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1 pt-4 border-t border-line">
        <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-controls="menu-lateral" title={collapsed ? "Mostrar menú" : undefined}
          className={`${itemClass(collapsed)} text-ink-soft hover:text-ink hover:bg-paper-raised/60`}>
          <ToggleIcon size={collapsed ? 20 : 17} aria-hidden="true" className="shrink-0" />
          <span className={collapsed ? "sr-only" : ""}>{collapsed ? "Mostrar menú" : "Ocultar menú"}</span>
        </button>
        {SECONDARY_NAV.map((item) => (
          <Item key={item.to} {...item} collapsed={collapsed} />
        ))}
        {collapsed ? null : <SidebarAccount loading={loading} />}
      </div>
    </aside>
  );
}
