import { useSyncExternalStore } from "react";
import { fetchDollarRates, typicalRates } from "../services/market/dollarRates.js";
import { loadState, saveState } from "../services/storage.js";

const CACHE_KEY = "cotizacion-dolar-v1";
const REFRESH_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 12000;

function readCache() {
  const cached = loadState(CACHE_KEY);
  return Array.isArray(cached?.rates?.banks) && cached.rates.banks.length && Number.isFinite(cached.rates.at) ? cached : null;
}

// Una sola lectura para toda la app: la tarjeta de Inicio y el valor de las cuentas en
// dólares muestran siempre el mismo dato y no descargan el archivo dos veces.
let snapshot = null;
let request = null;
const listeners = new Set();

function getSnapshot() {
  snapshot ||= { rates: readCache()?.rates ?? null, status: "loading" };
  return snapshot;
}

function update(changes) {
  snapshot = { ...getSnapshot(), ...changes };
  listeners.forEach((listener) => listener());
}

async function refresh() {
  if (request) return;
  const controller = new AbortController();
  request = controller;
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  update({ status: "loading" });
  try {
    const next = await fetchDollarRates(controller.signal);
    if (request !== controller) return;
    saveState(CACHE_KEY, { rates: next, fetchedAt: Date.now() });
    update({ rates: next, status: "ready" });
  } catch {
    if (request === controller) update({ status: "error" });
  } finally {
    clearTimeout(timer);
    if (request === controller) request = null;
  }
}

function refreshIfOld() {
  if (document.visibilityState === "hidden") return;
  const cached = readCache();
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (age >= 0 && age < REFRESH_MS) update({ status: "ready" });
  else refresh();
}

function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", refreshIfOld);
    refreshIfOld();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", refreshIfOld);
    const pending = request;
    request = null;
    pending?.abort();
  };
}

const ignore = () => () => {};

// Muestra al instante la última lectura guardada y la renueva si tiene más de 30 minutos,
// también al volver a la app. Si la red falla, conserva la guardada. `enabled: false` no
// consulta nada: quien no usa dólares no descarga la cotización.
export function useDollarRates(enabled = true) {
  const { rates, status } = useSyncExternalStore(enabled ? subscribe : ignore, getSnapshot);
  return { rates, status, refresh };
}

// Cotización disponible ahora mismo, fuera de React (al guardar un movimiento).
export function currentDollarRates() {
  return typicalRates(getSnapshot().rates?.banks);
}
