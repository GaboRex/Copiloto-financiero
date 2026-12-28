import React, { useEffect, useState } from "react";
import { useCountUp } from "../../hooks/useCountUp.js";

function colorFor(score) {
  if (score <= 40) return "rgb(var(--brick))";
  if (score <= 60) return "rgb(var(--ochre))";
  if (score <= 80) return "#5C8A72";
  return "rgb(var(--teal))";
}

// El color del arco es decorativo; el texto usa tonos con contraste AA.
function textColorFor(score) {
  if (score <= 40) return "rgb(var(--brick))";
  if (score <= 60) return "rgb(var(--ochre-ink))";
  return "rgb(var(--teal))";
}

function levelFor(score) {
  if (score <= 40) return "Crítica";
  if (score <= 60) return "Débil";
  if (score <= 80) return "Estable";
  return "Sólida";
}

export function FinancialScoreGauge({ score, size = 96 }) {
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  // El arco se dibuja desde cero y el número cuenta a la par.
  const [drawn, setDrawn] = useState(0);
  useEffect(() => { const frame = requestAnimationFrame(() => setDrawn(score)); return () => cancelAnimationFrame(frame); }, [score]);
  const shownScore = Math.round(useCountUp(score, 900));
  const offset = circumference * (1 - drawn / 100);
  const color = colorFor(score);

  return (
    <div className="flex items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Salud financiera ${score}%, ${levelFor(score)}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth="10" fill="none" style={{ stroke: "rgb(var(--paper-raised))" }} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth="10"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ stroke: color, transition: "stroke-dashoffset 900ms cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        />
        <text x="50%" y="52%" textAnchor="middle" fontSize="22" fontFamily="Lora, serif" fontWeight="600" style={{ fill: "rgb(var(--ink))" }}>
          {shownScore}%
        </text>
      </svg>
      <div>
        <div className="font-display font-semibold" style={{ color: textColorFor(score) }}>
          {levelFor(score)}
        </div>
        <div className="text-ink-soft text-xs">Salud financiera</div>
      </div>
    </div>
  );
}
