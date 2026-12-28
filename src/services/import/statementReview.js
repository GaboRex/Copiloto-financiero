// Prepara la revisión de un extracto: qué ya está registrado, qué es un traspaso
// entre cuentas propias y qué categoría sugerir. Nada se guarda hasta confirmar.
import { baseCurrency, isDollarAccount } from "../financial/currency.js";
import { getTransactionBalanceDelta, isAssetAccount, isSpendingAccount } from "../financial/ledger.js";
import { daysBetweenInclusive } from "../financial/format.js";

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const cents = (value) => Math.round((Number(value) || 0) * 100);
const normalize = (text) => String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

// Huella corta y estable (cyrb53). Permite recordar cuentas bancarias sin guardar su número.
export function fingerprint(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const char of String(text)) {
    const code = char.codePointAt(0);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const RULES = [
  ["gasto", "transporte", /gasolin|surtidor|parqueo|uber|yango|indrive|taxi|teleferic|peaje/],
  ["gasto", "alimentacion", /pollo|restaur|cafe|pizza|burger|comida|super|hipermaxi|ketal|fidalgo|mercado|panader|helad|paleta|almuerzo|cena|snack|salte/],
  ["gasto", "servicios", /tigo|entel|viva\b|delapaz|epsas|internet|agua|luz|telefon|recarga/],
  ["gasto", "salud", /farma|clinic|hospital|laborator|dental|seguro/],
  ["gasto", "educacion", /universi|colegio|curso|libreria/],
  ["gasto", "entretenimiento", /netflix|spotify|cine|steam|disney|hbo/],
  ["gasto", "vivienda", /alquiler|expensas/],
  ["ingreso", "salario", /sueldo|salario|planilla|haberes/],
];

// Primero lo que la persona eligió antes para el mismo comercio o contacto; luego palabras clave.
function suggestCategory(state, row, type) {
  const name = normalize(row.name);
  if (name) {
    const previous = state.transactions
      .filter((tx) => tx.type === type && tx.category && !tx.generated && normalize(tx.description).startsWith(name))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (previous && state.categories.some((item) => item.id === previous.category && item.type === type && !item.system)) return { category: previous.category, learned: true };
  }
  const text = normalize(`${row.description} ${row.title}`);
  const rule = RULES.find(([ruleType, , pattern]) => ruleType === type && pattern.test(text));
  return { category: rule ? rule[1] : type === "ingreso" ? "extra" : "otros", learned: false };
}

const dayGap = (a, b) => (a <= b ? daysBetweenInclusive(a, b) : daysBetweenInclusive(b, a)) - 1;

// `knownAccounts`: huella de número de cuenta -> id de cuenta de la app.
export function reviewStatement(state, statement, accountId, knownAccounts = {}) {
  const own = state.transactions.filter((tx) => tx.accountId === accountId);
  const ids = new Set(state.transactions.map((tx) => tx.id));
  // Antes del saldo inicial (o del último ajuste) el dinero ya está contado en el saldo.
  const baseline = own.filter((tx) => ["initial_balance", "balance_adjustment", "migration_balance"].includes(tx.origin)).map((tx) => tx.date).sort().at(-1) || null;
  const free = new Set(own.filter((tx) => !tx.id.startsWith("imp-") || tx.type === "transferencia").filter((tx) => !["initial_balance", "balance_adjustment", "migration_balance"].includes(tx.origin)));
  const seen = new Map();

  const rows = statement.rows.map((row) => {
    const key = [accountId, statement.bank, row.date, row.time, cents(row.amount), row.balance === null ? "" : cents(row.balance), row.reference].join("|");
    const count = seen.get(key) || 0;
    seen.set(key, count + 1);
    return { row, id: `imp-${fingerprint(count ? `${key}|${count}` : key)}` };
  });
  const exact = (id) => ids.has(id) || ids.has(`${id}-a`);
  // El propio traspaso importado no debe contar también como registro manual de otra fila.
  rows.forEach(({ id }) => free.forEach((tx) => { if (tx.id === id || tx.id === `${id}-a`) free.delete(tx); }));

  // Duplicados uno a uno, buscando primero la fecha exacta.
  const matches = new Map();
  for (let gap = 0; gap <= 3; gap += 1) {
    for (const { row, id } of rows) {
      if (exact(id) || matches.has(id)) continue;
      for (const tx of free) {
        if (gap > (tx.type === "transferencia" ? 3 : 1)) continue;
        if (dayGap(String(tx.date).slice(0, 10), row.date) !== gap || cents(getTransactionBalanceDelta(tx)) !== cents(row.amount)) continue;
        matches.set(id, tx);
        free.delete(tx);
        break;
      }
    }
  }

  const items = rows.map(({ row, id }) => {
    const type = row.amount > 0 ? "ingreso" : "gasto";
    const other = row.counterpartAccounts.map((number) => knownAccounts[fingerprint(number)]).find((candidate) => candidate && candidate !== accountId && state.accounts.some((account) => account.id === candidate && isAssetAccount(account) && !isDollarAccount(account, baseCurrency(state))));
    const match = matches.get(id);
    const status = exact(id) || match ? "registered" : baseline && row.date < baseline ? "before_baseline" : "new";
    const { category, learned } = suggestCategory(state, row, type);
    return {
      id, type, date: row.date, time: row.time, amount: Math.abs(row.amount), signed: row.amount,
      description: row.description, bankTitle: row.title, paymentMethod: row.paymentMethod,
      counterpartAccounts: row.counterpartAccounts,
      category, learned, transferAccountId: other || "", status,
      matchedDescription: match?.description || "", sameDayAsBaseline: Boolean(baseline) && row.date === baseline,
      selected: status === "new",
    };
  });
  return { items, baseline };
}

// Saldo que tendría la cuenta según el banco hoy: el del extracto más lo registrado después.
export function bankBalanceToday(state, accountId, statement) {
  const later = state.transactions.filter((tx) => tx.accountId === accountId && String(tx.date).slice(0, 10) > statement.to);
  return money(statement.closingBalance + later.reduce((sum, tx) => sum + getTransactionBalanceDelta(tx), 0));
}

// Cuentas con las que puede haber un traspaso: de una tarjeta de crédito no entra dinero, y con
// una cuenta en dólares falta saber cuánto llegó (se hace desde Movimientos).
export function transferOptions(state, accountId, type) {
  return state.accounts.filter((account) => account.id !== accountId && !isDollarAccount(account, baseCurrency(state)) && (type === "gasto" || isAssetAccount(account)));
}

export function buildStatementTransactions(state, { accountId, items = [] }) {
  if (!state.accounts.some((account) => account.id === accountId && isSpendingAccount(account))) return [];
  const ids = new Set(state.transactions.map((tx) => tx.id));
  return items.flatMap((item) => {
    const amount = money(item.amount);
    const income = item.type === "ingreso";
    if (!item.id || ids.has(item.id) || ids.has(`${item.id}-a`) || !(amount > 0) || !["ingreso", "gasto"].includes(item.type) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return [];
    ids.add(item.id);
    const description = String(item.description || "").trim() || (income ? "Ingreso" : "Gasto");
    if (item.transferAccountId) {
      const other = transferOptions(state, accountId, item.type).find((account) => account.id === item.transferAccountId);
      if (!other) return [];
      const common = { type: "transferencia", amount, date: item.date, description, category: "transferencia", origin: "internal_transfer", generated: true, transferGroupId: item.id };
      const leg = (suffix, id, balanceDelta) => ({ id: `${item.id}-${suffix}`, ...common, accountId: id, linkedAccountId: id, balanceDelta });
      return [leg("a", accountId, income ? amount : -amount), leg("b", other.id, income ? -amount : amount)];
    }
    return [{
      id: item.id, type: item.type, description, amount, date: item.date, category: item.category, accountId, linkedAccountId: accountId,
      paymentMethod: item.paymentMethod, origin: "user", generated: false, recurringId: null, budgetId: null, budgetItemId: null,
    }];
  });
}

// Aviso antes de marcar un movimiento como traspaso con otra cuenta propia.
export function transferWarning(state, item, otherAccountId) {
  const other = state.accounts.find((account) => account.id === otherAccountId);
  if (!other) return "";
  const transactions = state.transactions.filter((tx) => tx.accountId === otherAccountId);
  const similar = transactions.find((tx) => tx.type !== "transferencia" && cents(getTransactionBalanceDelta(tx)) === -cents(item.signed) && dayGap(String(tx.date).slice(0, 10), item.date) <= 3);
  if (similar) return `En ${other.name} ya registraste “${similar.description}” por el mismo monto. Si es este traspaso, elimínalo para no contarlo dos veces.`;
  const baseline = transactions.some((tx) => ["initial_balance", "balance_adjustment"].includes(tx.origin) && tx.date > item.date);
  return baseline ? `El saldo de ${other.name} se fijó después de esta fecha, así que cambiará con este traspaso.` : "";
}

// Memoria de este dispositivo: huella del número de cuenta -> cuenta de la app.
const MEMORY_KEY = "copiloto-cuentas-extracto";

export function loadKnownAccounts(storage = globalThis.localStorage) {
  try { return JSON.parse(storage.getItem(MEMORY_KEY)) || {}; } catch { return {}; }
}

export function rememberAccounts(statement, accountId, items, storage = globalThis.localStorage) {
  const known = { ...loadKnownAccounts(storage), [fingerprint(statement.accountNumber)]: accountId };
  items.forEach((item) => {
    if (item.transferAccountId && item.counterpartAccounts?.length === 1) known[fingerprint(item.counterpartAccounts[0])] = item.transferAccountId;
  });
  try { storage.setItem(MEMORY_KEY, JSON.stringify(known)); } catch { /* Sin almacenamiento: se volverá a elegir. */ }
}

export function importableAccounts(state) {
  return state.accounts.filter((account) => isSpendingAccount(account) && !isDollarAccount(account, baseCurrency(state)));
}

// Cuenta recordada o, si no, la única cuyo nombre menciona al banco.
export function guessAccount(state, statement, knownAccounts) {
  const accounts = importableAccounts(state);
  const remembered = knownAccounts[fingerprint(statement.accountNumber)];
  if (accounts.some((account) => account.id === remembered)) return remembered;
  const pattern = { sol: /\b(banco\s?)?sol(idario)?\b|bancosol/, bisa: /\bbisa\b/, bnb: /\bbnb\b|nacional de bolivia/ }[statement.bank];
  const named = accounts.filter((account) => pattern.test(normalize(account.name)));
  return named.length === 1 ? named[0].id : "";
}
