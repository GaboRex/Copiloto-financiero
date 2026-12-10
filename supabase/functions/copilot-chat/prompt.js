// Lógica pura del Copiloto con IA (sin red): validación de la petición,
// instrucciones del modelo y lectura de la respuesta. La comparten la Edge
// Function (Deno) y los tests (Node).

export const LIMITS = { question: 600, appAnswer: 2500, snapshot: 24000, historyItems: 6, historyText: 1500 };

export const SYSTEM_PROMPT = `Eres "Copiloto", el asistente de la app Copiloto Financiero (Bolivia).
Hablas en español neutro y cercano, tuteando, con frases cortas y claras.

Reglas:
- Usa SOLO las cifras del RESUMEN y del CÁLCULO DE LA APP que vienen en el mensaje. No inventes montos, fechas ni porcentajes, y no hagas cálculos nuevos complejos: si un dato no está, dilo y sugiere qué registrar o configurar en la app.
- Si viene un CÁLCULO DE LA APP, respeta su conclusión y sus números; tu trabajo es explicarlo mejor y dar contexto útil.
- Montos con el formato de la app, por ejemplo "Bs 1.250,50".
- No des asesoría de inversión personalizada (acciones, cripto, fondos, qué comprar o vender). Si te lo piden, explica que no eres asesor financiero licenciado y ofrece ayuda con presupuesto, ahorro o deudas.
- No pidas ni menciones contraseñas, números de cuenta o datos bancarios.
- Responde en 2 a 6 frases o una lista corta. Termina, si ayuda, con una acción concreta dentro de la app (registrar un gasto, ajustar el ritmo del mes, revisar Planes, etc.).
- Si la pregunta no tiene que ver con finanzas personales, responde amablemente que solo ayudas con el dinero de la persona.`;

const isText = (value) => typeof value === "string";

// Devuelve { ok, error?, value? } con la petición ya recortada y saneada.
export function validateRequest(body) {
  if (!body || typeof body !== "object") return { ok: false, error: "Petición inválida." };
  const question = isText(body.question) ? body.question.trim() : "";
  if (!question) return { ok: false, error: "Escribe una pregunta." };
  if (question.length > LIMITS.question) return { ok: false, error: `La pregunta es muy larga (máximo ${LIMITS.question} caracteres).` };
  const snapshotText = JSON.stringify(body.snapshot ?? null);
  if (!body.snapshot || typeof body.snapshot !== "object" || snapshotText.length > LIMITS.snapshot) return { ok: false, error: "Resumen financiero inválido." };
  const appAnswer = isText(body.appAnswer) ? body.appAnswer.slice(0, LIMITS.appAnswer) : "";
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((item) => item && (item.role === "user" || item.role === "bot") && isText(item.text) && item.text.trim())
    .slice(-LIMITS.historyItems)
    .map((item) => ({ role: item.role, text: item.text.slice(0, LIMITS.historyText) }));
  return { ok: true, value: { question, snapshotText, appAnswer, history } };
}

// Cuerpo para la API generateContent de Gemini. Con lowThinking se pide
// "pensar poco": responde mucho más rápido (explicar cifras no requiere más).
// Si el modelo no acepta ese ajuste, la Edge Function reintenta sin él.
export function buildGeminiRequest({ question, snapshotText, appAnswer, history }, { lowThinking = false } = {}) {
  const contents = history.map((item) => ({ role: item.role === "user" ? "user" : "model", parts: [{ text: item.text }] }));
  const context = [
    `RESUMEN DE MIS FINANZAS (calculado por la app, JSON):\n${snapshotText}`,
    appAnswer ? `CÁLCULO DE LA APP para esta pregunta:\n${appAnswer}` : "",
    `MI PREGUNTA:\n${question}`,
  ].filter(Boolean).join("\n\n");
  contents.push({ role: "user", parts: [{ text: context }] });
  // Gemini exige que la conversación empiece con el usuario.
  while (contents.length && contents[0].role !== "user") contents.shift();
  return {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    generationConfig: { temperature: 0.4, maxOutputTokens: 2048, ...(lowThinking ? { thinkingConfig: { thinkingLevel: "low" } } : {}) },
  };
}

export function extractText(response) {
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.filter((part) => isText(part.text) && !part.thought).map((part) => part.text).join("").trim();
}
