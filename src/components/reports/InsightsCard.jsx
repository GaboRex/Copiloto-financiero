import React, { useState } from "react";
import { useFinanceState } from "../../context/FinanceContext.jsx";
import { generateInsights } from "../../services/financial/insights.js";
import { InsightCard } from "../finance/cards.jsx";
import { Card } from "../ui/primitives.jsx";
import { Empty, linkClass } from "./chartParts.jsx";

const SHOWN = 3;

export function InsightsCard() {
  const [showAll, setShowAll] = useState(false);
  const insights = generateInsights(useFinanceState());
  return <Card title="Observaciones">
    {insights.length ? <div className="flex flex-col gap-4">{(showAll ? insights : insights.slice(0, SHOWN)).map((item) => <InsightCard key={item.id} insight={item} />)}</div> : <Empty text="Registra movimientos reales para recibir observaciones basadas en tus datos." />}
    {insights.length > SHOWN ? <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={`${linkClass} -mx-2 mt-2`}>{showAll ? "Ver menos" : `Ver las ${insights.length} observaciones`}</button> : null}
  </Card>;
}
