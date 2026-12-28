import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDollarRates } from "../services/market/dollarRates.js";
import { loadState, saveState } from "../services/storage.js";

const CACHE_KEY = "cotizacion-dolar-v1";
const REFRESH_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 12000;

function readCache() {
  const cached = loadState(CACHE_KEY);
  return Array.isArray(cached?.rates?.banks) && cached.rates.banks.length && Number.isFinite(cached.rates.at) ? cached : null;
}

// Muestra al instante la última lectura guardada y la renueva si tiene más de 30 minutos,
// también al volver a la app. Si la red falla, conserva la guardada.
export function useDollarRates() {
  const [rates, setRates] = useState(() => readCache()?.rates ?? null);
  const [status, setStatus] = useState("loading");
  const request = useRef(null);

  const refresh = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    setStatus("loading");
    try {
      const next = await fetchDollarRates(controller.signal);
      if (request.current !== controller) return;
      saveState(CACHE_KEY, { rates: next, fetchedAt: Date.now() });
      setRates(next);
      setStatus("ready");
    } catch {
      if (request.current === controller) setStatus("error");
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }, []);

  useEffect(() => {
    const refreshIfOld = () => {
      if (document.visibilityState === "hidden") return;
      const cached = readCache();
      const age = cached ? Date.now() - cached.fetchedAt : Infinity;
      if (age >= 0 && age < REFRESH_MS) setStatus("ready");
      else refresh();
    };
    refreshIfOld();
    document.addEventListener("visibilitychange", refreshIfOld);
    return () => {
      document.removeEventListener("visibilitychange", refreshIfOld);
      const pending = request.current;
      request.current = null;
      pending?.abort();
    };
  }, [refresh]);

  return { rates, status, refresh };
}
