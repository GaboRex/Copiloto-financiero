import React, { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Lightbulb, Sparkles, ShieldCheck } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Card, Input, Button, Modal } from "../components/ui/primitives.jsx";
import { answerQuestion } from "../services/financial/copilotEngine.js";
import { buildCopilotSnapshot } from "../services/copilot/snapshot.js";
import { aiSupported, appCalculationFor, askCopilotAI, readAiPreference, saveAiPreference } from "../services/copilot/aiClient.js";
import { SectionGuide } from "../components/SectionGuide.jsx";
import { useAuth } from "../auth/AuthContext.jsx";

const SUGERENCIAS = [
  "¿Cómo voy este mes?",
  "¿Puedo comprar un celular de Bs 3.500?",
  "¿En qué estoy gastando más?",
  "¿Cuánto puedo ahorrar este mes?",
  "¿Cómo puedo llegar antes a mi objetivo?",
  "¿Qué deuda debería priorizar?",
];

export default function Copiloto() {
  const state = useFinanceState();
  // La IA necesita una cuenta iniciada (la Edge Function verifica la sesión).
  const canUseAi = aiSupported && Boolean(useAuth().user);
  const firstName = String(state.profile.name || "").trim().split(/\s+/)[0];
  const [aiPreference, setAiPreference] = useState(() => readAiPreference());
  const aiEnabled = canUseAi && aiPreference;
  const [consentOpen, setConsentOpen] = useState(false);
  const [messages, setMessages] = useState([
    { role: "bot", text: `Hola${firstName ? `, ${firstName}` : ""}. Soy tu copiloto financiero. Pregúntame lo que quieras sobre tu dinero.` },
  ]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [quota, setQuota] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, pending]);

  function setAi(enabled) {
    setAiPreference(enabled);
    saveAiPreference(enabled);
  }

  async function enviar(text) {
    const q = (text ?? input).trim();
    if (!q || pending) return;
    setInput("");
    const history = messages.slice(1);
    setMessages((m) => [...m, { role: "user", text: q }]);

    if (!aiEnabled) {
      setMessages((m) => [...m, { role: "bot", text: answerQuestion(state, q), source: "app" }]);
      return;
    }
    setPending(true);
    try {
      const result = await askCopilotAI({ question: q, snapshot: buildCopilotSnapshot(state), appAnswer: appCalculationFor(state, q), history });
      setQuota({ used: result.used, limit: result.limit });
      setMessages((m) => [...m, { role: "bot", text: result.answer, source: "ia" }]);
    } catch (error) {
      // Sin IA, responde el motor de reglas de la app: el Copiloto nunca se queda mudo.
      setMessages((m) => [...m, { role: "bot", text: answerQuestion(state, q), source: "app", notice: `${error.message} Te respondo con los cálculos de la app.` }]);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 h-[calc(100dvh-9rem)] md:h-[calc(100dvh-6rem)]">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Copiloto</h1>
        {canUseAi ? <button type="button" role="switch" aria-checked={aiEnabled} onClick={() => (aiEnabled ? setAi(false) : setConsentOpen(true))}
          className={`inline-flex items-center gap-2 rounded-full border px-3 min-h-[40px] text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${aiEnabled ? "border-teal/40 bg-teal/10 text-teal" : "border-line text-ink-soft hover:text-ink"}`}>
          <Sparkles size={15} aria-hidden="true" />Respuestas con IA
          <span aria-hidden="true" className={`relative h-5 w-9 rounded-full transition-colors ${aiEnabled ? "bg-teal" : "bg-line"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-paper shadow transition-transform ${aiEnabled ? "translate-x-[18px]" : "translate-x-0.5"}`} />
          </span>
        </button> : null}
      </div>

      <Card className="flex-1 flex flex-col overflow-hidden !p-0">
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-3" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2 animate-fade-in-up ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              {m.role === "bot" && <Bot size={18} className="text-teal shrink-0 mt-1" aria-hidden="true" />}
              <div className={`max-w-[85%] sm:max-w-[80%] text-sm leading-relaxed px-3.5 py-2.5 whitespace-pre-line ${m.role === "user" ? "bg-ink text-paper rounded-2xl rounded-br-md" : "bg-paper-raised rounded-2xl rounded-bl-md"}`}>
                {m.notice ? <p className="mb-1.5 text-xs text-ochre-ink">{m.notice}</p> : null}
                {m.text}
                {m.source ? <p className="mt-1.5 flex items-center gap-1 text-[11px] text-ink-soft">
                  {m.source === "ia" ? <><Sparkles size={11} aria-hidden="true" />Con IA · cifras de la app</> : "Calculado por la app"}
                </p> : null}
              </div>
              {m.role === "user" && <User size={18} className="text-ink-soft shrink-0 mt-1" aria-hidden="true" />}
            </div>
          ))}
          {pending ? <div className="flex gap-2 justify-start animate-fade-in-up">
            <Bot size={18} className="text-teal shrink-0 mt-1" aria-hidden="true" />
            <div className="bg-paper-raised rounded-2xl rounded-bl-md px-3.5 py-3 flex items-center gap-1.5" role="status" aria-label="El Copiloto está pensando">
              {[0, 1, 2].map((dot) => <span key={dot} className="h-2 w-2 rounded-full bg-ink-soft/60 motion-safe:animate-bounce" style={{ animationDelay: `${dot * 140}ms` }} />)}
            </div>
          </div> : null}
          <div ref={endRef} />
        </div>

        <details className="px-4 sm:px-5 pb-3" open={messages.length <= 1}>
          <summary className="text-xs font-medium cursor-pointer flex items-center gap-1.5 mb-2"><Lightbulb size={13} aria-hidden="true" /> Sugerencias</summary>
          <div className="flex flex-wrap gap-2">
            {SUGERENCIAS.map((s) => (
              <button key={s} disabled={pending} onClick={() => enviar(s)} className="text-sm border border-line-strong/60 rounded-full px-3.5 py-2 min-h-[40px] text-left hover:bg-paper-raised disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
                {s}
              </button>
            ))}
          </div>
        </details>

        <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="flex gap-2 p-3 border-t border-line">
          <Input aria-label="Pregunta para el Copiloto" className="flex-1" maxLength={600} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pregúntale algo a tu copiloto..." />
          <Button type="submit" size="md" disabled={pending || !input.trim()} aria-label="Enviar pregunta al Copiloto">
            <Send size={15} aria-hidden="true" />
          </Button>
        </form>
      </Card>

      <p className="text-ink-soft text-xs">
        {aiEnabled ? "Con IA, las cifras siguen saliendo de la app; la IA solo las explica." : "Las respuestas usan los datos que registraste."} Revisa los supuestos antes de decidir.
        {quota ? ` Hoy: ${quota.used} de ${quota.limit} preguntas con IA.` : ""}
      </p>
      <SectionGuide section="copilot" />

      <Modal open={consentOpen} onClose={() => setConsentOpen(false)} title="Respuestas con IA">
        <div className="flex flex-col gap-4 text-sm">
          <p>El Copiloto puede responder con <strong>Google Gemini</strong> para conversar de forma más natural sobre tus finanzas.</p>
          <div className="rounded-xl bg-paper-raised/70 p-3.5 flex gap-3">
            <ShieldCheck size={20} aria-hidden="true" className="text-teal shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1.5">
              <p><strong>Qué se envía:</strong> tu pregunta y un resumen con cifras (saldo total, gastos por categoría, ritmo del mes, pagos próximos, objetivos y presupuestos).</p>
              <p><strong>Qué nunca se envía:</strong> tu nombre, tu email, nombres de cuentas o bancos ni las descripciones de tus movimientos.</p>
            </div>
          </div>
          <p className="text-ink-soft">Usamos el plan gratuito de Gemini: Google puede usar lo que se envía para mejorar sus productos. No guardamos tus preguntas. Puedes desactivarlo cuando quieras y el Copiloto seguirá respondiendo con los cálculos de la app.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setConsentOpen(false)}>Ahora no</Button>
            <Button onClick={() => { setAi(true); setConsentOpen(false); }}><Sparkles size={15} aria-hidden="true" />Activar</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
