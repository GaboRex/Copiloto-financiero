// Tema claro / oscuro / automático (sigue al sistema). La preferencia se guarda
// en este navegador; index.html la aplica antes de pintar para evitar parpadeos.
import { useCallback, useEffect, useSyncExternalStore } from "react";

export const THEME_KEY = "copiloto-financiero:theme";
const THEME_COLORS = { light: "#F3F0E4", dark: "#121A18" };
const listeners = new Set();
const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

export function readThemePreference() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function resolveTheme(preference = readThemePreference()) {
  if (preference === "light" || preference === "dark") return preference;
  return media?.matches ? "dark" : "light";
}

export function applyTheme(preference = readThemePreference()) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(preference);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  // Durante el lanzamiento la barra del sistema es verde; index.html la restaura al cerrar.
  if (document.documentElement.classList.contains("launching")) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[resolved]);
}

export function setThemePreference(preference) {
  try {
    if (preference === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, preference);
  } catch { /* sin almacenamiento: solo se aplica en esta visita */ }
  current = preference;
  applyTheme(preference);
  listeners.forEach((listener) => listener());
}

let current = typeof window !== "undefined" ? readThemePreference() : "system";

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Si la preferencia es "system", seguir los cambios del sistema en vivo.
media?.addEventListener?.("change", () => {
  if (current === "system") { applyTheme("system"); listeners.forEach((listener) => listener()); }
});

export function useTheme() {
  const preference = useSyncExternalStore(subscribe, () => current, () => "system");
  const resolved = useSyncExternalStore(subscribe, () => resolveTheme(current), () => "light");
  useEffect(() => { applyTheme(current); }, []);
  const toggle = useCallback(() => setThemePreference(resolveTheme(current) === "dark" ? "light" : "dark"), []);
  return { preference, resolved, setPreference: setThemePreference, toggle };
}
