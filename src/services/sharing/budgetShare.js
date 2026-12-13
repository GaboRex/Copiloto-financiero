// Links de solo lectura para compartir un presupuesto. El link solo muestra el
// plan (partidas, lo gastado, notas y links), nunca cuentas ni movimientos.
import { supabase } from "../supabase/client.js";

export const sharingAvailable = Boolean(supabase);

export function shareUrl(token, origin = globalThis.location?.origin || "") {
  return `${origin}/p/${token}`;
}

function fail(error, fallback) {
  const offline = /fetch|network/i.test(error?.message || "");
  return new Error(offline ? "No hay conexión. Inténtalo de nuevo." : fallback);
}

export async function getActiveShare(budgetId) {
  if (!supabase) return null;
  const { data, error } = await supabase.from("budget_shares").select("token").eq("budget_id", budgetId).is("revoked_at", null).maybeSingle();
  if (error) throw fail(error, "No pudimos revisar si este presupuesto está compartido.");
  return data?.token || null;
}

export async function shareBudget(budgetId) {
  const { data, error } = await supabase.rpc("share_budget", { p_budget_id: budgetId });
  if (error) throw fail(error, error.code === "P0002" ? "Espera a que el presupuesto termine de guardarse y vuelve a intentarlo." : "No pudimos crear el link.");
  return data;
}

export async function unshareBudget(budgetId) {
  const { error } = await supabase.rpc("unshare_budget", { p_budget_id: budgetId });
  if (error) throw fail(error, "No pudimos desactivar el link.");
}

export async function fetchSharedBudget(token) {
  if (!supabase) throw new Error("Los presupuestos compartidos no están disponibles en esta versión.");
  const { data, error } = await supabase.rpc("get_shared_budget", { p_token: token });
  if (error) throw fail(error, "No pudimos abrir este presupuesto.");
  return data || null;
}
