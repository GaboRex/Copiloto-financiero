import { Home, ArrowLeftRight, Target, BarChart3, Bot, Wallet, Settings } from "lucide-react";

export const MAIN_NAV = [
  { to: "/", label: "Inicio", icon: Home, end: true },
  { to: "/movimientos", label: "Movimientos", short: "Movim.", icon: ArrowLeftRight, also: ["/importar"] },
  { to: "/planes", label: "Planes", icon: Target },
  { to: "/analisis", label: "Análisis", icon: BarChart3 },
  { to: "/copiloto", label: "Copiloto", icon: Bot },
];

export const SECONDARY_NAV = [
  { to: "/cuentas", label: "Cuentas", icon: Wallet },
  { to: "/configuracion", label: "Configuración", icon: Settings },
];

// Barra inferior del móvil: Inicio va al centro, destacado.
export const MOBILE_NAV = [MAIN_NAV[1], MAIN_NAV[2], MAIN_NAV[0], MAIN_NAV[3], MAIN_NAV[4]];
