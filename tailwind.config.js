/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["Lora", "serif"],
        sans: ["IBM Plex Sans", "sans-serif"],
      },
      // Colores como variables CSS (canales RGB) para soportar tema claro y oscuro
      // sin duplicar clases. Los valores viven en src/index.css (:root y .dark).
      colors: {
        paper: "rgb(var(--paper) / <alpha-value>)",
        "paper-raised": "rgb(var(--paper-raised) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        "ink-soft": "rgb(var(--ink-soft) / <alpha-value>)",
        teal: { DEFAULT: "rgb(var(--teal) / <alpha-value>)", light: "rgb(var(--teal-light) / <alpha-value>)" },
        // Superficie de marca (tarjeta "Disponible", avatares) y su texto.
        brand: "rgb(var(--brand) / <alpha-value>)",
        "on-brand": "rgb(var(--on-brand) / <alpha-value>)",
        // ochre es decorativo; para texto usar ochre-ink (AA en ambos temas).
        ochre: { DEFAULT: "rgb(var(--ochre) / <alpha-value>)", ink: "rgb(var(--ochre-ink) / <alpha-value>)" },
        brick: "rgb(var(--brick) / <alpha-value>)",
        // Acción principal (p. ej. "Registrar movimiento"); texto encima: on-honey.
        honey: "rgb(var(--honey) / <alpha-value>)",
        "on-honey": "rgb(var(--on-honey) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        // Borde de controles: 3:1 sobre paper (WCAG 1.4.11).
        "line-strong": "rgb(var(--line-strong) / <alpha-value>)",
      },
      // Se usaba `shadow-card` sin definirlo; ahora existe para toasts y elementos flotantes.
      boxShadow: {
        card: "var(--shadow-card)",
      },
      // Usan fill-mode `backwards`: al terminar no queda ningún transform aplicado
      // (un transform residual atraparía elementos `position: fixed` descendientes).
      // Sistema de movimiento: duraciones cortas y curvas suaves. Todo se
      // desactiva con prefers-reduced-motion (ver index.css).
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "fade-in-up": { from: { opacity: "0", transform: "translateY(10px)" }, to: { opacity: "1", transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "scale(0.96)" }, to: { opacity: "1", transform: "none" } },
        "sheet-up": { from: { transform: "translateY(100%)" }, to: { transform: "none" } },
        "check-in": { "0%": { opacity: "0", transform: "scale(0.6)" }, "60%": { opacity: "1", transform: "scale(1.08)" }, "100%": { transform: "none" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
      },
      animation: {
        "fade-in": "fade-in 200ms ease-out backwards",
        "fade-in-up": "fade-in-up 360ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        "pop-in": "pop-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        "sheet-up": "sheet-up 300ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        "check-in": "check-in 520ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
        shimmer: "shimmer 1.6s linear infinite",
      },
      borderRadius: {
        DEFAULT: "6px",
      },
    },
  },
  plugins: [],
};
