// Cliente del Copiloto con IA: llama a la Edge Function copilot-chat.
import { supabase, supabaseConfigured } from "../supabase/client.js";
import { answerQuestion, extractAmount } from "../financial/copilotEngine.js";

export const AI_PREF_KEY = "copiloto-financiero:copiloto-ia";
export const aiSupported = supabaseConfigured;

export function readAiPreference() {
  try { return localStorage.getItem(AI_PREF_KEY) === "1"; } catch { return false; }
}
export function saveAiPreference(enabled) {
  try { localStorage.setItem(AI_PREF_KEY, enabled ? "1" : "0"); } catch { /* sin almacenamiento: solo no se recuerda */ }
}

// Cálculo exacto de la app que acompaña a la pregunta, solo para intenciones
// cuyo texto lleva únicamente cifras (comprar algo, ahorrar un monto).
export function appCalculationFor(state, question, referenceDate = new Date()) {
  const q = String(question || "").toLowerCase();
  const hasAmount = extractAmount(q) !== null;
  const purchase = /(puedo comprar|permitirme|comprar)/.test(q) && hasAmount;
  const saving = /ahorrar/.test(q) && hasAmount;
  return purchase || saving ? answerQuestion(state, question, referenceDate) : "";
}

export class CopilotAiError extends Error {
  constructor(message, code = "error") { super(message); this.code = code; }
}

export async function askCopilotAI({ question, snapshot, appAnswer, history }) {
  if (!supabase) throw new CopilotAiError("La IA solo funciona con tu cuenta iniciada.", "unavailable");
  const { data, error } = await supabase.functions.invoke("copilot-chat", { body: { question, snapshot, appAnswer, history } });
  if (error) {
    let message = "No pude conectarme con la IA.";
    let code = "network";
    try {
      const payload = await error.context?.json?.();
      if (payload?.error) { message = payload.error; code = payload.code || "error"; }
    } catch { /* respuesta sin JSON */ }
    throw new CopilotAiError(message, code);
  }
  if (!data?.answer) throw new CopilotAiError("La IA no devolvió una respuesta.", "empty");
  return data;
}
