// Cuentas en dólares dentro de un perfil en bolivianos.
//
// El libro guarda cada cuenta en su propia moneda: en una cuenta en dólares, el saldo y los
// montos de sus movimientos son dólares. Para sumar, `toBaseState` arma una vista en bolivianos:
// * el saldo vale lo que pagan hoy por esos dólares, así que cambia cada día;
// * cada movimiento conserva su valor del día en que se registró (`baseAmount`), para que los
//   gastos e ingresos pasados no cambien con la cotización.
// Las reglas de cálculo reciben siempre esa vista y no necesitan saber de monedas.

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

// Antes de esta fecha no existían cuentas en otra moneda: una cuenta con moneda distinta a la
// del perfil solo quedó así por cambiar la moneda principal "sin conversión".
export const DOLLAR_ACCOUNTS_SINCE = Date.parse("2026-12-28T16:00:00Z");

export const baseCurrency = (state) => (state?.profile?.currency === "USD" ? "USD" : "BOB");

export function isDollarAccount(account, base = "BOB") {
  return base !== "USD" && account?.currency === "USD";
}

export function getDollarAccounts(state) {
  const base = baseCurrency(state);
  return (state?.accounts || []).filter((account) => isDollarAccount(account, base));
}

export function normalizeAccountCurrency(account, base) {
  if (!account.currency || account.currency === base) return account;
  const createdAt = Date.parse(account.createdAt || "");
  const allowed = isDollarAccount(account, base) && createdAt >= DOLLAR_ACCOUNTS_SINCE;
  return allowed ? account : { ...account, currency: base };
}

// Último cambio usado en el libro: respaldo cuando no hay cotización en este dispositivo.
export function lastLedgerRate(state) {
  const ids = new Set(getDollarAccounts(state).map((account) => account.id));
  let latest = null;
  (state?.transactions || []).forEach((transaction) => {
    if (!ids.has(transaction.accountId) || !(transaction.baseAmount > 0) || !(transaction.amount > 0)) return;
    if (!latest || String(transaction.date) > String(latest.date)) latest = transaction;
  });
  return latest ? latest.baseAmount / latest.amount : null;
}

export function toBaseState(state, rate) {
  const ids = new Set(getDollarAccounts(state).map((account) => account.id));
  if (!ids.size) return state;
  const value = rate > 0 ? rate : 0;
  return {
    ...state,
    accounts: state.accounts.map((account) => (ids.has(account.id)
      ? { ...account, nativeBalance: money(account.balance), balance: money(account.balance * value) }
      : account)),
    transactions: state.transactions.map((transaction) => {
      if (!ids.has(transaction.accountId)) return transaction;
      const amount = transaction.baseAmount > 0 ? money(transaction.baseAmount) : money(transaction.amount * value);
      const valued = { ...transaction, nativeAmount: transaction.amount, amount };
      if (transaction.balanceDelta != null) {
        valued.nativeDelta = transaction.balanceDelta;
        valued.balanceDelta = Number(transaction.balanceDelta) < 0 ? -amount : amount;
      }
      return valued;
    }),
  };
}

// Anota el valor en bolivianos de los movimientos nuevos o editados de cuentas en dólares.
export function stampBaseAmounts(previous, next, rate) {
  if (next === previous || next.transactions === previous?.transactions || !(rate > 0)) return next;
  const ids = new Set(getDollarAccounts(next).map((account) => account.id));
  if (!ids.size) return next;
  const known = new Set(previous?.transactions || []);
  let changed = false;
  const transactions = next.transactions.map((transaction) => {
    if (known.has(transaction) || !ids.has(transaction.accountId) || transaction.baseAmount > 0) return transaction;
    changed = true;
    return { ...transaction, baseAmount: money(transaction.amount * rate) };
  });
  return changed ? { ...next, transactions } : next;
}

// Al editar el monto se mantiene el cambio del día en que se registró; al mover el
// movimiento a otra cuenta, ese valor deja de servir.
export function rebaseAmount(previous, next) {
  const { baseAmount, ...rest } = next;
  if (previous.accountId !== next.accountId || !(previous.baseAmount > 0) || !(previous.amount > 0)) return rest;
  return { ...rest, baseAmount: money((previous.baseAmount / previous.amount) * next.amount) };
}

// Un traspaso entre monedas tiene dos montos: lo que sale y lo que llega.
export function convertAmount(amount, from, to, rate) {
  if (from === to) return money(amount);
  if (!(rate > 0)) return null;
  return money(to === "USD" ? amount / rate : amount * rate);
}
