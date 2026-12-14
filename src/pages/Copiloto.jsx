import React, { useState, useRef, useEffect } from "react";
import { ArrowUp, Bot, Sparkles, ShieldCheck } from "lucide-react";
import { useFinanceState } from "../context/FinanceContext.jsx";
import { Button, Modal } from "../components/ui/primitives.jsx";
import { CopilotBot } from "../components/brand/CopilotBot.jsx";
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

// Alto del chat: toda la pantalla menos la cabecera y la barra inferior (móvil)
// o el margen de la página (escritorio), para que solo se desplacen los mensajes.
const CHAT_HEIGHT = "h-[calc(100dvh-3.4rem-1.25rem-5.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:h-[calc(100dvh-4rem)]";

export default function Copiloto() {
  const state = useFinanceState();
  // La IA necesita una cuenta iniciada (la Edge Function verifica la sesión).
  const canUseAi = aiSupported && Boolean(useAuth().user);
  const firstName = String(state.profile.name || "").trim().split(/\s+/)[0];
  const [aiPreference, setAiPreference] = useState(() => readAiPreference());
  const aiEnabled = canUseAi && aiPreference;
  const [consentOpen, setConsentOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [quota, setQuota] = useState(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const box = scrollRef.current;
    if (box && messages.length) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  function setAi(enabled) {
    setAiPreference(enabled);
    saveAiPreference(enabled);
  }

  async function enviar(text) {
    const q = (text ?? input).trim();
    if (!q || pending) return;
    setInput("");
    const history = messages;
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

  const empty = messages.length === 0;

  return (
    <div className={`flex flex-col ${CHAT_HEIGHT}`}>
      <div className="flex items-center justify-between gap-2 pb-3">
        <h1 className="font-display text-2xl font-semibold">Copiloto</h1>
        <div className="flex items-center gap-1">
          {canUseAi ? <button type="button" role="switch" aria-checked={aiEnabled} aria-label="Respuestas con IA" onClick={() => (aiEnabled ? setAi(false) : setConsentOpen(true))}
            className={`inline-flex items-center gap-2 rounded-full border pl-3 pr-1.5 min-h-[40px] text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal ${aiEnabled ? "border-teal/40 bg-teal/10 text-teal" : "border-line text-ink-soft hover:text-ink"}`}>
            <Sparkles size={15} aria-hidden="true" /><span>IA</span>
            <span aria-hidden="true" className={`relative h-6 w-10 rounded-full transition-colors ${aiEnabled ? "bg-teal" : "bg-line"}`}>
              <span className={`absolute left-0 top-1 h-4 w-4 rounded-full bg-paper shadow transition-transform ${aiEnabled ? "translate-x-5" : "translate-x-1"}`} />
            </span>
          </button> : null}
          <SectionGuide section="copilot" compact />
        </div>
      </div>

      {/* En móvil el chat ocupa todo el ancho; en escritorio, una tarjeta. */}
      <section aria-label="Conversación con el Copiloto" className="-mx-4 sm:mx-0 flex flex-1 min-h-0 flex-col overflow-hidden border-y sm:border sm:rounded-2xl border-line bg-paper sm:shadow-card">
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5" aria-live="polite">
          {empty ? <EmptyState firstName={firstName} aiEnabled={aiEnabled} onAsk={enviar} /> : <div className="flex flex-col gap-3">
            {messages.map((m, i) => m.role === "user"
              ? <div key={i} className="flex justify-end animate-fade-in-up">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2.5 text-[0.95rem] leading-relaxed text-paper whitespace-pre-line">{m.text}</p>
              </div>
              : <div key={i} className="flex items-end gap-2 animate-fade-in-up">
                <BotAvatar />
                <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-paper-raised px-3.5 py-2.5 text-[0.95rem] leading-relaxed whitespace-pre-line">
                  {m.notice ? <p className="mb-1.5 text-xs text-ochre-ink">{m.notice}</p> : null}
                  {m.text}
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-ink-soft">
                    {m.source === "ia" ? <><Sparkles size={11} aria-hidden="true" />Con IA · cifras de la app</> : "Calculado por la app"}
                  </p>
                </div>
              </div>)}
            {pending ? <div className="flex items-end gap-2 animate-fade-in-up">
              <BotAvatar />
              <div className="rounded-2xl rounded-bl-md bg-paper-raised px-4 py-3.5 flex items-center gap-1.5" role="status" aria-label="El Copiloto está pensando">
                {[0, 1, 2].map((dot) => <span key={dot} className="h-2 w-2 rounded-full bg-ink-soft/60 motion-safe:animate-bounce" style={{ animationDelay: `${dot * 140}ms` }} />)}
              </div>
            </div> : null}
          </div>}
        </div>

        {/* Sugerencias en una fila deslizable cuando ya hay conversación. */}
        {!empty ? <div className="flex gap-2 overflow-x-auto px-4 pb-2 pt-1 sm:px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Sugerencias">
          {SUGERENCIAS.map((s) => <button key={s} type="button" disabled={pending} onClick={() => enviar(s)}
            className="shrink-0 whitespace-nowrap rounded-full border border-line px-3 min-h-[44px] sm:min-h-[36px] text-xs text-ink-soft hover:text-ink hover:bg-paper-raised disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{s}</button>)}
        </div> : null}

        <form onSubmit={(e) => { e.preventDefault(); enviar(); inputRef.current?.focus(); }} className="border-t border-line px-3 pt-2.5 pb-2 sm:px-4">
          <div className="flex items-end gap-2 rounded-3xl border border-line bg-paper-raised/60 pl-4 pr-1.5 py-1.5 focus-within:border-teal/60 focus-within:ring-2 focus-within:ring-teal/20">
            <textarea ref={inputRef} rows={1} aria-label="Pregunta para el Copiloto" maxLength={600} value={input} enterKeyHint="send"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(); } }}
              placeholder="Pregúntale algo a tu copiloto…"
              className="flex-1 resize-none bg-transparent py-2 text-base leading-6 max-h-32 [field-sizing:content] placeholder:text-ink-soft/80 focus:outline-none" />
            <button type="submit" disabled={pending || !input.trim()} aria-label="Enviar pregunta"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-on-brand transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper">
              <ArrowUp size={19} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 px-1 text-xs text-ink-soft">
            {aiEnabled ? "Con IA: las cifras salen de la app y Gemini las explica." : "Respuestas calculadas con tus datos."} Revisa antes de decidir.
            {quota ? ` · ${quota.used}/${quota.limit} hoy` : ""}
          </p>
        </form>
      </section>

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

function BotAvatar() {
  return <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal/15 text-teal"><Bot size={15} /></span>;
}

// Pantalla inicial: la mascota saluda y las sugerencias están a un toque.
function EmptyState({ firstName, aiEnabled, onAsk }) {
  return <div className="flex min-h-full flex-col items-center justify-center gap-4 sm:gap-5 py-1 text-center">
    <div className="relative grid h-20 w-20 sm:h-24 sm:w-24 shrink-0 place-items-center rounded-full bg-teal shadow-[0_14px_30px_-12px_rgba(31,92,86,0.55)] overflow-hidden">
      <div aria-hidden="true" className="absolute inset-x-0 -top-1/3 h-2/3 rounded-full bg-white/10 blur-xl" />
      <CopilotBot mood="happy" size={80} className="relative mt-2 w-[70%] h-auto" />
    </div>
    <div>
      <p className="font-display text-xl font-semibold">Hola{firstName ? `, ${firstName}` : ""}</p>
      <p className="mt-1 text-sm text-ink-soft max-w-xs mx-auto">Pregúntame lo que quieras sobre tu dinero.{aiEnabled ? " Estoy usando IA para explicarte mejor." : ""}</p>
    </div>
    <div className="grid w-full max-w-lg grid-cols-1 sm:grid-cols-2 gap-2">
      {SUGERENCIAS.map((s) => <button key={s} type="button" onClick={() => onAsk(s)}
        className="rounded-xl border border-line bg-paper px-3.5 py-2.5 min-h-[44px] text-left text-sm transition hover:bg-paper-raised hover:border-line-strong/60 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">{s}</button>)}
    </div>
  </div>;
}
