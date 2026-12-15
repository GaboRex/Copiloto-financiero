import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { CopilotBot } from "./brand/CopilotBot.jsx";

// Créditos y contacto de quienes desarrollan la app.
export const CREDITS = [
  { name: "Gabriel Solutions", detail: "Portafolio", href: "https://portafolio-web-gn.vercel.app" },
  { name: "Nicolas Fuentes", detail: "LinkedIn", href: "https://www.linkedin.com/in/nicol%C3%A1s-fuentes-rodr%C3%ADguez-b80b47285/" },
];

const linkClass = "rounded-sm underline decoration-line-strong/60 underline-offset-4 transition-colors hover:text-teal hover:decoration-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal";

function Credits({ className = "" }) {
  return <p className={className}>
    Hecho en Bolivia por{" "}
    {CREDITS.map((credit, index) => <React.Fragment key={credit.href}>
      {index > 0 ? " y " : null}
      <a href={credit.href} target="_blank" rel="noopener noreferrer" className={`${linkClass} whitespace-nowrap py-1.5 text-ink`}>
        {credit.name}<span className="sr-only"> ({credit.detail}, se abre en otra pestaña)</span>
      </a>
    </React.Fragment>)}
  </p>;
}

// El robot se asoma sobre la línea del pie y presenta a sus creadores. El globo
// aparece la primera vez que se ve; fuera de pantalla, las animaciones se pausan.
function CreatorsScene() {
  const sceneRef = useRef(null);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  const [happy, setHappy] = useState(false);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) { setInView(true); setSeen(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setSeen(true);
    }, { threshold: 0.4 });
    observer.observe(sceneRef.current);
    return () => observer.disconnect();
  }, []);

  return <div ref={sceneRef} className="flex items-end gap-4 sm:gap-5"
    onPointerEnter={() => setHappy(true)} onPointerLeave={() => setHappy(false)} onFocus={() => setHappy(true)} onBlur={() => setHappy(false)}>
    <div aria-hidden="true" className={`relative h-[5.25rem] w-[5.5rem] shrink-0 overflow-hidden rounded-t-full bg-brand sm:h-24 sm:w-[6.5rem] ${inView ? "" : "bot-paused"}`}>
      <CopilotBot mood={happy ? "happy" : "idle"} size={92} className="absolute left-1/2 top-2 h-auto w-[88%] -translate-x-1/2" />
    </div>
    <div style={{ transformOrigin: "0 60%", animationDelay: "150ms" }} className={`relative mb-3 min-w-0 rounded-2xl bg-paper-raised px-4 py-2.5 sm:mb-4 sm:px-5 sm:py-3 ${seen ? "bot-bubble" : "opacity-0"}`}>
      <span aria-hidden="true" className="absolute -left-1.5 bottom-6 h-3.5 w-3.5 rotate-45 rounded-sm bg-paper-raised" />
      <p className="font-display text-[0.9375rem] font-semibold leading-snug text-ink">¡Hola! Ellos me crearon</p>
      <ul className="mt-0.5 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6">
        {CREDITS.map(({ name, detail, href }) => <li key={href}>
          <a href={href} target="_blank" rel="noopener noreferrer" className="group inline-flex min-h-[36px] items-center gap-1 rounded-sm text-[0.8125rem] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal sm:min-h-[28px]">
            <span className="underline decoration-line-strong underline-offset-4 transition-colors group-hover:text-teal group-hover:decoration-teal">{name}</span>
            <span className="hidden text-ink-soft min-[400px]:inline">· {detail}</span>
            <ArrowUpRight size={14} aria-hidden="true" className="shrink-0 text-teal transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        </li>)}
      </ul>
    </div>
  </div>;
}

// variant "full": el robot con sus creadores y la línea legal.
// "compact": solo texto, para el login (que ya tiene su propio robot).
export function SiteFooter({ variant = "full", className = "" }) {
  if (variant === "compact") {
    return <footer className={`text-xs leading-6 text-ink-soft text-center lg:text-left ${className}`}>
      <Credits />
      <p><Link to="/privacidad" className={`${linkClass} inline-block py-1.5`}>Política de privacidad</Link></p>
    </footer>;
  }

  return <footer className={`text-xs leading-6 text-ink-soft ${className}`}>
    <CreatorsScene />
    <div className="flex items-center justify-between gap-x-4 border-t border-line pt-2">
      <p className="leading-5">© {new Date().getFullYear()} Copiloto Financiero · Hecho en Bolivia</p>
      <Link to="/privacidad" className={`${linkClass} py-2.5`}>Privacidad</Link>
    </div>
  </footer>;
}
