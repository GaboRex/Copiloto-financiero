import React from "react";
import { Navigate, Routes, Route, useLocation } from "react-router-dom";
import { useFinanceMeta, useFinanceState } from "./context/FinanceContext.jsx";
import { useAuth } from "./auth/AuthContext.jsx";
import { OnboardingFlow } from "./onboarding/OnboardingFlow.jsx";
import { AppShell } from "./layout/AppShell.jsx";
import Inicio from "./pages/Inicio.jsx";
import Movimientos from "./pages/Movimientos.jsx";
import Importar from "./pages/Importar.jsx";
import Cuentas from "./pages/Cuentas.jsx";
import Planes from "./pages/Planes.jsx";
import Analisis from "./pages/Analisis.jsx";
import Copiloto from "./pages/Copiloto.jsx";
import FlujoDeDinero from "./pages/FlujoDeDinero.jsx";
import Configuracion from "./pages/Configuracion.jsx";
import Login from "./pages/Login.jsx";
import AuthCallback from "./pages/AuthCallback.jsx";
import Privacidad from "./pages/Privacidad.jsx";
import PresupuestoCompartido from "./pages/PresupuestoCompartido.jsx";
import { DataStatus } from "./components/DataStatus.jsx";
import { LocalMigrationPrompt } from "./components/LocalMigrationPrompt.jsx";
import { LoadingScreen } from "./components/LoadingScreen.jsx";

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/privacidad" element={<Privacidad />} />
    <Route path="/p/:token" element={<PresupuestoCompartido />} />
    <Route path="/*" element={<ProtectedApplication />} />
  </Routes>;
}

function ProtectedApplication() {
  const state = useFinanceState();
  const meta = useFinanceMeta();
  const auth = useAuth();
  const location = useLocation();
  const localMode = import.meta.env.VITE_DATA_MODE === "local";

  if (auth.loading || meta.status === "loading") return <LoadingScreen />;
  if (!localMode && !auth.user && !auth.guest) return <Navigate to="/login" replace state={{ returnTo: `${location.pathname}${location.search}` }} />;

  // Usuario nuevo / no configurado: bienvenida -> configuración -> guía.
  // No usa rutas propias a propósito, para no interferir con la navegación
  // normal de la app ni con enlaces que alguien pudiera tener guardados.
  if (!state.profile.onboardingCompleted) {
    return <><OnboardingFlow /><DataStatus /><LocalMigrationPrompt /></>;
  }

  return (<>
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Inicio />} />
        <Route path="/movimientos" element={<Movimientos />} />
        <Route path="/importar" element={<Importar />} />
        <Route path="/cuentas" element={<Cuentas />} />
        <Route path="/planes" element={<Planes />} />
        <Route path="/analisis" element={<Analisis />} />
        <Route path="/copiloto" element={<Copiloto />} />
        <Route path="/puedo-comprarlo" element={<Navigate to="/?comprar=1" replace />} />
        <Route path="/flujo-de-dinero" element={<FlujoDeDinero />} />
        <Route path="/configuracion" element={<Configuracion />} />
        <Route path="/onboarding" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    <DataStatus />
    <LocalMigrationPrompt />
  </>);
}
