// Cotización del dólar por banco. Fuente: rates.csv de dolar_tracking, un proyecto
// personal de terceros sin garantías: todo lo que llega se valida antes de mostrarse.
export const RATES_URL = "https://mrdavid656.github.io/dolar_tracking/rates.csv";
export const SOURCE_URL = "https://mrdavid656.github.io/dolar_tracking/";

const TIME_ZONE = "America/La_Paz";
// La fuente publica dos lecturas al día (07:00 y 19:00); más de 36 h indica que se detuvo.
const STALE_MS = 36 * 60 * 60 * 1000;
// Un banco que dejó de aparecer hace más de una semana ya no se menciona como faltante.
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;
// Un valor muy alejado del resto es un error de lectura, no una ganga.
const MAX_DEVIATION = 0.2;

const HISTORY_DAYS = 31;

const round = (value) => Math.round(value * 10000) / 10000;
const dayOf = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(at);

const toRate = (text) => {
  const value = Number(text);
  return String(text ?? "").trim() !== "" && Number.isFinite(value) && value > 0 ? value : null;
};

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Devuelve la última lectura con bancos, o null si el archivo no tiene el formato esperado.
// `sell` es lo que cobra el banco (tú compras) y `buy` lo que paga (tú vendes).
export function parseDollarRates(csv) {
  const lines = String(csv ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  const header = (lines.shift() || "").split(",").map((name) => name.trim().toLowerCase());
  const [time, name, buy, sell, official] = ["timestamp", "bank", "buy", "sell", "official"].map((key) => header.indexOf(key));
  if ([time, name, buy, sell, official].includes(-1)) return null;

  const readings = new Map();
  for (const line of lines) {
    const cells = line.split(",").map((cell) => cell.trim());
    const at = Date.parse(cells[time]);
    if (!Number.isFinite(at) || !cells[name]) continue;
    if (!readings.has(at)) readings.set(at, []);
    readings.get(at).push({ name: cells[name], buy: toRate(cells[buy]), sell: toRate(cells[sell]), official: toRate(cells[official]) });
  }

  const isBank = (row) => row.name !== "BCB" && row.name !== "Parallel";
  const times = [...readings.keys()].sort((a, b) => b - a);
  // Valor de compra de cada día (la última lectura), para saber cuánto cambió.
  const history = [];
  for (const at of times) {
    const day = dayOf(at);
    if (history.at(-1)?.day === day) continue;
    const buys = readings.get(at).filter((row) => isBank(row) && row.sell != null && row.buy != null && row.buy <= row.sell).map((row) => row.buy);
    if (buys.length) history.push({ day, buy: round(median(buys)) });
    if (history.length >= HISTORY_DAYS) break;
  }
  for (const at of times) {
    const rows = readings.get(at);
    const quoted = rows.filter((row) => isBank(row) && row.sell != null && row.buy != null && row.buy <= row.sell);
    if (!quoted.length) continue;
    const midSell = median(quoted.map((row) => row.sell));
    const midBuy = median(quoted.map((row) => row.buy));
    const near = (value, reference) => Math.abs(value - reference) / reference <= MAX_DEVIATION;
    const banks = quoted
      .filter((row) => near(row.sell, midSell) && near(row.buy, midBuy))
      .map((row) => ({ name: row.name, buy: row.buy, sell: row.sell }))
      .sort((a, b) => a.sell - b.sell || b.buy - a.buy || a.name.localeCompare(b.name, "es"));
    if (!banks.length) continue;
    const present = new Set(banks.map((bank) => bank.name));
    const recent = times.filter((other) => other < at && at - other <= RECENT_MS).flatMap((other) => readings.get(other));
    const missing = [...new Set([...rows, ...recent].filter(isBank).map((row) => row.name))].filter((bank) => !present.has(bank));
    const parallel = rows.find((row) => row.name === "Parallel");
    return {
      at,
      banks,
      history,
      missing: missing.sort((a, b) => a.localeCompare(b, "es")),
      official: rows.find((row) => row.name === "BCB")?.official ?? null,
      parallel: parallel?.buy != null && parallel.sell != null ? { buy: parallel.buy, sell: parallel.sell } : null,
    };
  }
  return null;
}

// Cambio de referencia: el banco del medio, no el mejor ni el peor. `buy` es lo que te
// pagarían por tus dólares (con eso se valoran tus cuentas) y `sell` lo que te cobrarían.
export function typicalRates(banks) {
  if (!banks?.length) return null;
  return { buy: round(median(banks.map((bank) => bank.buy))), sell: round(median(banks.map((bank) => bank.sell))) };
}

// Valor de compra de hace `days` días (o el más cercano anterior), o null si no hay historial.
export function buyRateDaysAgo(rates, days = 7) {
  if (!rates?.history?.length) return null;
  const target = dayOf(rates.at - days * 86400000);
  return rates.history.find((entry) => entry.day <= target)?.buy ?? null;
}

// Dónde conviene comprar (venta más baja) y dónde vender (compra más alta), con empates.
export function bestRates(banks) {
  const sell = Math.min(...banks.map((bank) => bank.sell));
  const buy = Math.max(...banks.map((bank) => bank.buy));
  return {
    toBuy: { rate: sell, names: banks.filter((bank) => bank.sell === sell).map((bank) => bank.name) },
    toSell: { rate: buy, names: banks.filter((bank) => bank.buy === buy).map((bank) => bank.name) },
  };
}

export function joinBankNames(names) {
  if (names.length <= 2) return names.join(" y ");
  return `${names[0]} y ${names.length - 1} más`;
}

export const isStale = (at, now = Date.now()) => now - at > STALE_MS;

// "hoy, 19:08", "ayer, 07:07" o "25 dic, 19:07", siempre en hora de Bolivia.
export function fmtReading(at, now = Date.now()) {
  const day = (value) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(value);
  const time = new Intl.DateTimeFormat("es-BO", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  if (day(at) === day(now)) return `hoy, ${time}`;
  if (day(at) === day(now - 86400000)) return `ayer, ${time}`;
  const date = new Intl.DateTimeFormat("es-BO", { timeZone: TIME_ZONE, day: "numeric", month: "short" }).format(at).replace(".", "");
  return `${date}, ${time}`;
}

export async function fetchDollarRates(signal) {
  const response = await fetch(RATES_URL, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`La fuente respondió ${response.status}`);
  const rates = parseDollarRates(await response.text());
  if (!rates) throw new Error("La fuente cambió de formato");
  return rates;
}
