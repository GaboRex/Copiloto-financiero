import React, { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, Link2, Share2 } from "lucide-react";
import { Button } from "../ui/primitives.jsx";
import { getActiveShare, shareBudget, shareUrl, unshareBudget } from "../../services/sharing/budgetShare.js";

// Link de solo lectura: deja claro qué se ve y qué no antes de crearlo.
export function BudgetShare({ budget }) {
  const [token, setToken] = useState(undefined); // undefined = cargando
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    getActiveShare(budget.id).then((value) => { if (active) setToken(value); }).catch((failure) => { if (active) { setToken(null); setError(failure.message); } });
    return () => { active = false; };
  }, [budget.id]);

  async function run(task) {
    setBusy(true);
    setError("");
    try { await task(); } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const url = token ? shareUrl(token) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("No pudimos copiar el link; cópialo a mano."); }
  }
  async function nativeShare() {
    try { await navigator.share({ title: budget.name, text: `Mira el presupuesto «${budget.name}»`, url }); } catch { /* Cancelado por la persona. */ }
  }

  return <div className="flex flex-col gap-4 text-sm">
    <div className="grid gap-2 rounded-lg bg-paper-raised p-3">
      <p className="flex items-start gap-2"><Eye size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />Quien tenga el link verá el nombre, las fechas, cada partida con lo planificado y lo gastado, sus notas y links, y tu primer nombre.</p>
      <p className="flex items-start gap-2 text-ink-soft"><EyeOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />No verá tus cuentas, tus saldos ni tus movimientos. No podrá editar nada.</p>
    </div>
    {token === undefined ? <p className="text-ink-soft" role="status">Revisando…</p>
      : token ? <>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-soft">Link para compartir</span>
          <input readOnly value={url} onFocus={(event) => event.target.select()} className="font-sans text-base sm:text-sm px-3 py-2 min-h-[44px] border border-line-strong rounded bg-paper-raised text-ink" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={copy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? "Copiado" : "Copiar"}</Button>
          {typeof navigator !== "undefined" && navigator.share ? <Button onClick={nativeShare}><Share2 size={16} aria-hidden="true" />Enviar</Button>
            : <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded bg-ink px-4 min-h-[44px] sm:min-h-[40px] text-sm font-medium text-paper hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">Ver página</a>}
        </div>
        <Button variant="ghost" className="text-brick hover:text-brick" disabled={busy} onClick={() => { if (window.confirm("¿Dejar de compartir? El link actual dejará de funcionar para siempre.")) run(async () => { await unshareBudget(budget.id); setToken(null); }); }}>Dejar de compartir</Button>
      </>
        : <Button disabled={busy} onClick={() => run(async () => setToken(await shareBudget(budget.id)))}><Link2 size={16} aria-hidden="true" />{busy ? "Creando…" : "Crear link"}</Button>}
    {error ? <p role="alert" className="rounded-lg bg-brick/10 p-3 text-brick">{error}</p> : null}
  </div>;
}
