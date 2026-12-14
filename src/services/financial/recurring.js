// ¿Este gasto es el pago de un gasto fijo (recurrente)? Por enlace (recurringId)
// o, si se registró a mano, por la misma descripción o la misma categoría con un
// monto parecido (±10 %, p. ej. una factura de luz que varía un poco).
const normalize = (text) => String(text || "").trim().toLowerCase();

export function paysRecurring(transaction, item) {
  if (!transaction || !item) return false;
  if (transaction.recurringId && transaction.recurringId === item.id) return true;
  if (normalize(transaction.description) && normalize(transaction.description) === normalize(item.name)) return true;
  const expected = Number(item.amount) || 0;
  return Boolean(item.category) && transaction.category === item.category && expected > 0
    && Math.abs((Number(transaction.amount) || 0) - expected) <= Math.max(0.01, expected * 0.1);
}

export function matchesActiveRecurringExpense(transaction, recurringExpenses = []) {
  return transaction?.type === "gasto" && recurringExpenses.some((item) => item.active !== false && paysRecurring(transaction, item));
}
