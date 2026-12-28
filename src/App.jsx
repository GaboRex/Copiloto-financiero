import React, { Suspense, lazy, useEffect } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router-dom";
import { useFinanceMeta, useFinanceState } from "./context/FinanceContext.jsx";
import { useAuth } from "./auth/AuthContext.jsx";
import { OnboardingFlow } from "./onboarding/OnboardingFlow.jsx";
import { AppShell } from "./layout/AppShell.jsx";
import Inicio from "./pages/Inicio.jsx";
import Movimientos from "./pages/Movimientos.jsx";
import Cuentas from "./pages/Cuentas.jsx";
import Planes from "./pages/Planes.jsx";
import Configuracion from "./pages/Configuracion.jsx";
import { DataStatus } from "./components/DataStatus.jsx";
import { LocalMigrationPrompt } from "./components/LocalMigrationPrompt.jsx";
import { LoadingScreen } from "./components/LoadingScreen.jsx";

// Páginas pesadas o poco frecuentes se descargan al abrirlas (Análisis trae
// los gráficos; Importar, el lector de PDF). Así la primera carga es más liviana.
const Importar = lazy(() => import("./pages/Importar.jsx"));
const Analisis = lazy(() => import("./pages/Analisis.jsx"));
const Copiloto = lazy(() => import("./pages/Copiloto.jsx"));
const FlujoDeDinero = lazy(() => import("./pages/FlujoDeDinero.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const AuthCallback = lazy(() => import("./pages/AuthCallback.jsx"));
const Privacidad = lazy(() => import("./pages/Privacidad.jsx"));
const PresupuestoCompartido = lazy(() => import("./pages/PresupuestoCompartido.jsx"));

// Avisa a la pantalla de lanzamiento (index.html) que ya hay contenido que mostrar.
// Dentro de Suspense, el efecto espera a que la página termine de descargarse.
function LaunchReady() {
  useEffect(() => { window.launchReady?.(); }, []);
  return null;
}

export default function App() {
  return <Suspense fallback={<LoadingScreen />}><Routes>
    <Route path="/login" element={<><Login /><LaunchReady /></>} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/privacidad" element={<Privacidad />} />
    <Route path="/p/:token" element={<PresupuestoCompartido />} />
    <Route path="/*" element={<ProtectedApplication />} />
  </Routes></Suspense>;
}

function ProtectedApplication() {
  const state = useFinanceState();
  const meta = useFinanceMeta();
  const auth = useAuth();
  const location = useLocation();
  const localMode = import.meta.env.VITE_DATA_MODE === "local";

  // El menú ya se puede usar mientras llegan los datos: cada sección muestra su esqueleto.
  if (auth.loading || meta.status === "loading") return <AppShell loading />;
  if (!localMode && !auth.user && !auth.guest) return <Navigate to="/login" replace state={{ returnTo: `${location.pathname}${location.search}` }} />;

  // Usuario nuevo / no configurado: bienvenida -> configuración -> guía.
  // No usa rutas propias a propósito, para no interferir con la navegación
  // normal de la app ni con enlaces que alguien pudiera tener guardados.
  if (!state.profile.onboardingCompleted) {
    return <><OnboardingFlow /><DataStatus /><LocalMigrationPrompt /><LaunchReady /></>;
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
    <LaunchReady />
  </>);
}
