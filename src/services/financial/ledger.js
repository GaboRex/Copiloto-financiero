import { isDollarAccount } from "./currency.js";
import { localDateString } from "./format.js";

export const NON_OPERATING_ORIGINS = new Set([
  "initial_balance",
  "balance_adjustment",
  "internal_transfer",
  "migration_balance",
]);

export function isCreditCard(account) {
  return account?.type === "tarjeta_credito";
}

export function isAssetAccount(account) {
  return Boolean(account) && !isCreditCard(account);
}

// Ahorros: una cuenta aparte. El dinero solo entra y sale por traspaso entre cuentas,
// y no cuenta como disponible para gastar. (El tipo "ahorro" es la cuenta bancaria de
// uso diario: "Cuenta de ahorro".)
export const SAVINGS_ACCOUNT_TYPE = "reserva_ahorro";

export function isSavingsAccount(account) {
  return account?.type === SAVINGS_ACCOUNT_TYPE;
}

// Movimientos que impiden borrar una cuenta. Los traspasos cuentan aunque sean generados:
// borrar la cuenta dejaría huérfano el tramo de la otra cuenta.
export function getBlockingMovements(transactions, accountId) {
  return (transactions || []).filter((transaction) => transaction.accountId === accountId && (!transaction.generated || transaction.type === "transferencia"));
}

// Cuentas de uso diario: admiten ingresos, gastos y ajustes de saldo.
export function isSpendingAccount(account) {
  return isAssetAccount(account) && !isSavingsAccount(account);
}

export function isOperatingTransaction(transaction) {
  return (transaction?.type === "ingreso" || transaction?.type === "gasto")
    && !NON_OPERATING_ORIGINS.has(transaction.origin);
}

export function isOpeningBalance(transaction) {
  return transaction?.type === "ingreso" && transaction.origin === "initial_balance";
}

// Lo que suma en los totales de ingresos y gastos: la actividad real y el saldo inicial de
// cada cuenta, que cuenta como ingreso en su fecha.
export function isIncomeOrExpense(transaction) {
  return isOperatingTransaction(transaction) || isOpeningBalance(transaction);
}

export function isRealUserTransaction(transaction) {
  return isOperatingTransaction(transaction) && !transaction.generated && (transaction.origin || "user") === "user";
}

export function getTransactionBalanceDelta(transaction) {
  if (Number.isFinite(Number(transaction?.balanceDelta))) return Number(transaction.balanceDelta);
  const amount = Number(transaction?.amount) || 0;
  if (transaction?.type === "ingreso") return amount;
  if (transaction?.type === "gasto") return -amount;
  return 0;
}

// Saldo negativo en que quedaría la cuenta al guardar un ingreso o gasto, o null si no hay
// nada que advertir. `previous` es el movimiento que se edita: su efecto ya está en el saldo.
// Las tarjetas no cuentan: su saldo negativo es la deuda utilizada.
export function getOverdraft(accounts, movement, previous = null) {
  const account = (accounts || []).find((item) => item.id === movement.accountId);
  if (!isSpendingAccount(account)) return null;
  const current = Number(account.balance) || 0;
  const reverted = previous?.accountId === account.id ? getTransactionBalanceDelta(previous) : 0;
  const after = Math.round((current - reverted + getTransactionBalanceDelta({ type: movement.type, amount: movement.amount })) * 100) / 100;
  return after < 0 && after < current ? { account, current, after } : null;
}

// Fecha del saldo inicial: la que eligió la persona si es válida y no es futura; si no, hoy.
function openingDate(value, createdAt) {
  const today = localDateString(createdAt);
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "") && localDateString(value) === value && value <= today ? value : today;
}

export function buildAccountCreation(payload, createId, createdAt = new Date()) {
  // Los ahorros siempre empiezan en cero: su saldo solo viene de traspasos.
  const enteredBalance = isSavingsAccount(payload) ? 0 : Math.max(0, Number(payload.balance) || 0);
  const accountId = payload.id || createId("acc");
  const creditCard = payload.type === "tarjeta_credito";
  const account = {
    id: accountId,
    name: String(payload.name || "").trim(),
    type: payload.type || "efectivo",
    balance: creditCard ? -enteredBalance : enteredBalance,
    currency: payload.currency || "BOB",
    createdAt: payload.createdAt || new Date(createdAt).toISOString(),
    creditLimit: creditCard && payload.creditLimit !== "" ? Number(payload.creditLimit) || null : null,
    statementDay: creditCard && payload.statementDay !== "" ? Number(payload.statementDay) || null : null,
    paymentDay: creditCard && payload.paymentDay !== "" ? Number(payload.paymentDay) || null : null,
    minimumPayment: creditCard && payload.minimumPayment !== "" ? Number(payload.minimumPayment) || null : null,
    rate: creditCard && payload.rate !== "" ? Number(payload.rate) || null : null,
  };

  // El saldo inicial cuenta como ingreso en su fecha (isIncomeOrExpense), pero no es un
  // ingreso habitual: no entra en comparaciones, salud financiera ni proyecciones.
  const openingTransaction = !creditCard && enteredBalance > 0 ? {
    id: `${accountId}-initial-balance`,
    type: "ingreso",
    description: `Saldo inicial — ${account.name}`,
    amount: enteredBalance,
    date: openingDate(payload.openingDate, createdAt),
    category: "saldo_inicial",
    accountId,
    linkedAccountId: accountId,
    paymentMethod: "transferencia",
    origin: "initial_balance",
    generated: true,
    createdAt: new Date(createdAt).toISOString(),
  } : null;

  return { account, openingTransaction };
}

export function buildTransfer(payload, accounts, createId, createdAt = new Date(), baseCurrency = "BOB") {
  const amount = Math.round((Number(payload.amount) || 0) * 100) / 100;
  const source = accounts.find((account) => account.id === payload.fromAccountId && isAssetAccount(account));
  // El destino puede ser otra cuenta de activo o una tarjeta (pagarla reduce su saldo utilizado).
  const destination = accounts.find((account) => account.id === payload.toAccountId && (isAssetAccount(account) || isCreditCard(account)));
  if (!(amount > 0) || !source || !destination || source.id === destination.id || Number(source.balance) < amount) return null;
  // Entre bolivianos y dólares llega otro monto (`toAmount`), en la moneda del destino. La parte
  // en dólares recuerda su valor en bolivianos: lo que de verdad se pagó o se recibió.
  const dollars = { source: isDollarAccount(source, baseCurrency), destination: isDollarAccount(destination, baseCurrency) };
  const crossed = dollars.source !== dollars.destination;
  const received = crossed ? Math.round((Number(payload.toAmount) || 0) * 100) / 100 : amount;
  if (!(received > 0)) return null;
  const transferGroupId = payload.transferGroupId || createId("transfer");
  const date = payload.date || localDateString(createdAt);
  const description = String(payload.description || "").trim() || (isCreditCard(destination) ? `Pago de ${destination.name}` : `Traspaso a ${destination.name}`);
  const common = { type: "transferencia", date, category: "transferencia", origin: "internal_transfer", generated: true, transferGroupId };
  return {
    source,
    destination,
    amount,
    received,
    outgoing: { id: createId("tx"), ...common, amount, ...(crossed && dollars.source ? { baseAmount: received } : {}), description, accountId: source.id, linkedAccountId: source.id, balanceDelta: -amount },
    incoming: { id: createId("tx"), ...common, amount: received, ...(crossed && dollars.destination ? { baseAmount: amount } : {}), description, accountId: destination.id, linkedAccountId: destination.id, balanceDelta: received },
  };
}

export function getRealMovementProgress(state) {
  const real = (state.transactions || []).filter(isRealUserTransaction);
  const hasIncome = real.some((transaction) => transaction.type === "ingreso");
  const hasExpense = real.some((transaction) => transaction.type === "gasto");
  return {
    hasIncome,
    hasExpense,
    complete: hasIncome && hasExpense,
    count: real.length,
  };
}
