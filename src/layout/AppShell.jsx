import React, { Suspense } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { WalletCards } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { GuestBanner, UserMenu } from "../components/UserMenu.jsx";
import { Bone, PageSkeleton } from "../components/PageSkeleton.jsx";
import { SiteFooter } from "../components/SiteFooter.jsx";
import { useStoredFlag } from "../hooks/useStoredFlag.js";
import { Sidebar } from "./Sidebar.jsx";
import { BottomNav } from "./BottomNav.jsx";

const headerLink = ({ isActive }) =>
  `h-11 w-11 grid place-items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${isActive ? "text-teal bg-paper-raised" : "text-ink-soft hover:text-ink"}`;

export function greeting(date = new Date()) {
  const hour = date.getHours();
  return hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
}

// En Inicio el encabezado saluda (la marca ya está en el ícono de la app);
// en las demás secciones muestra la marca. El tema vive en Configuración.
function MobileHeaderTitle({ isHome }) {
  const state = useFinanceState();
  if (!isHome) return <div className="flex items-center gap-2 font-display font-semibold"><img src="/favicon.svg" alt="" width="26" height="26" className="rounded-md" />Copiloto Financiero</div>;
  const today = new Date().toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" });
  const firstName = String(state.profile?.name || "").trim().split(/\s+/)[0];
  return <div className="min-w-0">
    <p className="text-ink-soft text-xs leading-tight first-letter:uppercase">{today}</p>
    <p className="font-display text-lg font-semibold leading-tight truncate">{greeting()}{firstName ? `, ${firstName}` : ""}</p>
  </div>;
}

// `loading`: el marco completo mientras llegan los datos, con el esqueleto de la sección abierta.
export function AppShell({ loading = false }) {
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [menuHidden, setMenuHidden] = useStoredFlag("copiloto-financiero:menu-oculto");
  return (
    <div className="min-h-screen flex">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">Ir al contenido</a>
      <Sidebar loading={loading} collapsed={menuHidden} onToggle={() => setMenuHidden(!menuHidden)} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className={`md:hidden sticky top-0 z-30 flex items-center justify-between gap-3 pl-4 pr-2 py-1.5 bg-paper/95 backdrop-blur pt-[max(0.375rem,env(safe-area-inset-top))] ${isHome ? "" : "border-b border-line"}`}>
          <MobileHeaderTitle isHome={isHome} />
          {/* Cuentas y la cuenta del usuario no caben en la barra inferior. En Inicio,
              Cuentas ya está en la tarjeta del saldo, así que el encabezado queda limpio. */}
          <nav aria-label="Accesos secundarios" className="flex items-center gap-1">
            {!isHome ? <NavLink to="/cuentas" className={headerLink} aria-label="Cuentas"><WalletCards size={20} aria-hidden="true" /></NavLink> : null}
            {loading ? <span aria-hidden="true" className="grid h-11 w-11 place-items-center"><Bone className="h-[30px] w-[30px] !rounded-full" /></span> : <UserMenu />}
          </nav>
        </header>
        <main id="contenido" tabIndex={-1} className={`flex-1 flex flex-col focus:outline-none px-4 py-5 md:px-8 md:py-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8 w-full mx-auto ${menuHidden ? "max-w-5xl md:max-w-6xl" : "max-w-5xl"}`}>
          <GuestBanner />
          {/* La clave por ruta reinicia la animación de entrada en cada cambio de página. */}
          <div key={location.pathname} className="animate-fade-in-up">
            {/* Mientras llega una página diferida, el marco (barra y encabezado) sigue visible. */}
            {loading ? <PageSkeleton /> : <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>}
          </div>
          {/* El chat del Copiloto ocupa toda la pantalla: sin pie de página.
              En páginas cortas, mt-auto lo lleva al fondo en vez de dejarlo flotando. */}
          {!loading && location.pathname !== "/copiloto" ? <SiteFooter className="mt-auto pt-12" /> : null}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
