// Edge Function: Copiloto con IA (Gemini).
//
// La app envía la pregunta, un RESUMEN agregado de las finanzas (sin nombres de
// cuentas, descripciones ni datos personales) y, si existe, el cálculo de la app.
// Aquí se verifica la sesión, se descuenta la cuota diaria y se consulta a Gemini.
// La clave de Gemini nunca llega al navegador. No se guardan preguntas ni respuestas.
//
// Secretos (Supabase > Edge Functions > Secrets):
//   GEMINI_API_KEY            obligatorio (Google AI Studio)
//   GEMINI_MODEL              opcional, por defecto "gemini-flash-lite-latest" (rápido)
//   COPILOT_DAILY_LIMIT       opcional, preguntas por persona y día (por defecto 30)
//   ALLOWED_ORIGINS           opcional, orígenes permitidos separados por coma
// SUPABASE_URL y SUPABASE_ANON_KEY los provee Supabase automáticamente.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { buildGeminiRequest, extractText, validateRequest } from "./prompt.js";

const env = (name: string, fallback?: string) => {
  const value = Deno.env.get(name) ?? fallback;
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

function corsHeaders(request: Request) {
  const origin = request.headers.get("origin") ?? "";
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": !allowed.length ? "*" : allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Método no permitido." }, 405);

  // 1. Sesión: el token de la persona (el cliente de Supabase lo envía solo).
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Inicia sesión para usar el Copiloto con IA." }, 401);
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(authorization.slice(7));
  if (userError || !userData?.user) return reply({ error: "Tu sesión expiró. Vuelve a iniciar sesión." }, 401);

  // 2. Petición válida y acotada.
  let body: unknown;
  try { body = await request.json(); } catch { return reply({ error: "Petición inválida." }, 400); }
  const checked = validateRequest(body);
  if (!checked.ok) return reply({ error: checked.error }, 400);

  // 3. Cuota diaria (se cuenta como la propia persona, con RLS).
  const limit = Number(Deno.env.get("COPILOT_DAILY_LIMIT") ?? 30) || 30;
  const { data: used, error: quotaError } = await supabase.rpc("claim_copilot_question");
  if (quotaError) {
    console.error("claim_copilot_question", quotaError);
    return reply({ error: "No se pudo verificar tu cuota de preguntas." }, 500);
  }
  if (Number(used) > limit) return reply({ error: `Llegaste al máximo de ${limit} preguntas con IA por hoy. Mañana se renueva.`, code: "quota" }, 429);

  // 4. Gemini. Primero pidiendo "pensar poco" (rápido); si el modelo no acepta ese
  //    ajuste (400), se reintenta una vez sin él.
  const model = env("GEMINI_MODEL", "gemini-flash-lite-latest");
  const deadline = Date.now() + 50000;
  const callGemini = (lowThinking: boolean) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env("GEMINI_API_KEY") },
    body: JSON.stringify(buildGeminiRequest(checked.value, { lowThinking })),
    signal: AbortSignal.timeout(Math.max(5000, deadline - Date.now())),
  });
  let geminiResponse: Response;
  const started = Date.now();
  try {
    geminiResponse = await callGemini(true);
    if (geminiResponse.status === 400) {
      console.warn("Gemini rechazó thinkingConfig; reintento sin él", (await geminiResponse.text()).slice(0, 300));
      geminiResponse = await callGemini(false);
    }
  } catch (error) {
    console.error("Gemini sin respuesta", model, `${Date.now() - started} ms`, error);
    return reply({ error: "La IA tardó demasiado en responder.", code: "upstream" }, 504);
  }
  if (!geminiResponse.ok) {
    // No se reenvía el detalle de Google al navegador; queda en los logs.
    console.error("Gemini", model, geminiResponse.status, (await geminiResponse.text()).slice(0, 500));
    const busy = geminiResponse.status === 429;
    return reply({ error: busy ? "La IA está saturada en este momento." : "La IA no pudo responder.", code: busy ? "busy" : "upstream" }, busy ? 503 : 502);
  }
  console.log("Gemini ok", model, `${Date.now() - started} ms`);
  const answer = extractText(await geminiResponse.json());
  if (!answer) return reply({ error: "La IA no devolvió una respuesta.", code: "empty" }, 502);
  return reply({ answer, used: Number(used), limit });
});
