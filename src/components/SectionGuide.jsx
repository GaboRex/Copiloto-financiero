import React, { useState } from "react";
import { HelpCircle } from "lucide-react";
import { useFinanceDispatch, useFinanceState } from "../context/FinanceContext.jsx";
import { Button, IconButton, Modal } from "./ui/primitives.jsx";

const GUIDES = {
  home: { title: "Conoce tu Inicio", points: ["Disponible para gastar es lo que tienes en tus cuentas menos lo comprometido en los próximos 30 días.", "Toca una cuenta para ver sus movimientos, o Administrar para editarlas y agregar otras.", "Ritmo del mes compara lo que gastas en el día a día con tu plan: Perfecto, Atención o Crítico.", "En Ver más de tu mes están tus presupuestos, tu salud financiera y el cierre del mes."] },
  movements: { title: "Conoce tus Movimientos", points: ["Registra aquí cada ingreso y gasto real.", "El saldo inicial de cada cuenta cuenta como ingreso en su fecha. Los ajustes no alteran tus ingresos.", "Configura movimientos recurrentes para mejorar las proyecciones."] },
  plans: { title: "Conoce tus Planes", points: ["Arma presupuestos para viajes o eventos y asigna cada gasto a su partida.", "Crea planes de ahorro y asócialos a una cuenta de Ahorros: el avance sube con cada traspaso.", "Registra tus deudas para ver sus cuotas y simular pagos.", "Los pagos y compromisos registrados alimentan las proyecciones."] },
  analysis: { title: "Conoce tu análisis financiero", points: ["Toca una parte del círculo o una categoría para ver cuánto cambió y sus movimientos más grandes.", "Frente al mes pasado compara los mismos días de cada mes. En Categorías ves qué subió y qué bajó.", "Lo que viene estima tu saldo día a día con tus cobros, pagos y gastos previstos. Desliza sobre la línea para ver cada fecha.", "En Ingresos y gastos en el tiempo, toca una barra para ver ese periodo. La tabla completa está debajo.", "Toca cada parte de Salud financiera para ver la razón y qué hacer.", "Toca Personalizar para ocultar los gráficos que no uses."] },
  copilot: { title: "Conoce tu Copiloto", points: ["Consulta cuánto tienes disponible, cómo va tu ritmo del mes y tus objetivos.", "Las cifras siempre las calcula la app con los datos que registraste; con IA activada, Gemini solo las explica.", "Si falta información, el Copiloto te indicará qué debes completar."] },
  accounts: { title: "Conoce tus Cuentas", points: ["Toca una cuenta para ver sus movimientos, o el lápiz para editarla o eliminarla.", "Las cuentas en dólares se suman a tu total en bolivianos, al precio que pagan los bancos ese día.", "Si corriges un saldo a mano, queda un ajuste en tu historial.", "Crea una cuenta de Ahorros para apartar dinero: solo recibe traspasos y no cuenta como disponible para gastar.", "Completa pago mínimo y fecha de las tarjetas para incorporarlas al análisis."] },
  settings: { title: "Conoce la Configuración", points: ["Cambiar de moneda requiere confirmar que los valores existentes no se convertirán.", "Puedes volver a ver la guía general cuando quieras.", "El modo demostración conserva y permite restaurar tus datos."] },
};

// compact: solo un ícono (para cabeceras donde no sobra espacio, como el chat).
export function SectionGuide({ section, autoOpen = true, compact = false }) {
  const state = useFinanceState();
  const dispatch = useFinanceDispatch();
  const [open, setOpen] = useState(() => autoOpen && !state.sectionGuidesSeen?.[section] && Object.keys(state.sectionGuidesSeen || {}).length === 0);
  const guide = GUIDES[section];
  if (!guide) return null;

  function close() {
    dispatch({ type: "MARK_SECTION_GUIDE_SEEN", payload: section });
    setOpen(false);
  }

  return (
    <>
      {compact
        ? <IconButton label="Guía de esta sección" onClick={() => setOpen(true)}><HelpCircle size={18} aria-hidden="true" /></IconButton>
        : <div className="pt-2">
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            <HelpCircle size={14} /> Guía de esta sección
          </Button>
        </div>}
      <Modal open={open} onClose={close} title={guide.title}>
        <div className="flex flex-col gap-3">
          {guide.points.map((point, index) => (
            <div key={point} className="flex gap-3 text-sm">
              <span className="w-6 h-6 rounded-full bg-teal/10 text-teal flex items-center justify-center shrink-0 text-xs">{index + 1}</span>
              <p className="text-ink-soft pt-0.5">{point}</p>
            </div>
          ))}
          <Button className="mt-2" onClick={close}>Entendido</Button>
        </div>
      </Modal>
    </>
  );
}
