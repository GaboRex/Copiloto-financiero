import { useState } from "react";

// Preferencia por persona en este navegador (si el almacenamiento falla, solo no se recuerda).
export function useStoredFlag(key) {
  const [value, setValue] = useState(() => { try { return localStorage.getItem(key) === "1"; } catch { return false; } });
  const update = (next) => { setValue(next); try { localStorage.setItem(key, next ? "1" : "0"); } catch { /* sin almacenamiento */ } };
  return [value, update];
}
