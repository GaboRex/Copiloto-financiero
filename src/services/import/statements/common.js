// Utilidades compartidas por los lectores de extractos. Los lectores son puros:
// reciben el texto con posiciones (ver pdfText.js) y devuelven movimientos.
export class StatementError extends Error {
  constructor(code, userMessage, cause) {
    super(userMessage, { cause });
    this.name = "StatementError";
    this.code = code;
    this.userMessage = userMessage;
  }
}

export const cents = (value) => Math.round(value * 100);
export const digits = (value) => String(value || "").replace(/\D/g, "");

export function formatChanged(bankName) {
  return new StatementError("format_changed", `No pudimos leer con seguridad este extracto de ${bankName}. Puede que el banco haya cambiado el formato; no guardamos nada.`);
}

export function unbalanced(bankName) {
  return new StatementError("unbalanced", `Los movimientos que leímos no cuadran con los saldos del extracto de ${bankName}. Por seguridad no importamos nada.`);
}

// "1.099,47" (Banco Sol) o "1,099.47" (BISA, BNB) -> 1099.47
export function parseAmount(text, decimal = ".") {
  const clean = String(text).replace(/[^\d.,-]/g, "");
  const number = decimal === "," ? clean.replace(/\./g, "").replace(",", ".") : clean.replace(/,/g, "");
  const value = Number(number);
  return number && Number.isFinite(value) ? value : null;
}

// "10/12/2026" -> "2026-12-10"
export function parseDay(text) {
  const match = String(text).match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (!match) return null;
  const [, day, month, year] = match;
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31 ? `${year}-${month}-${day}` : null;
}

// Agrupa los fragmentos en renglones por su altura, de arriba a abajo y de izquierda a derecha.
export function toLines(items, tolerance = 2) {
  const lines = [];
  for (const item of [...items].sort((a, b) => a.y - b.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(last.y - item.y) <= tolerance) last.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  return lines.map((line) => {
    const sorted = line.items.sort((a, b) => a.x - b.x);
    return { y: line.y, items: sorted, text: sorted.map((item) => item.text).join(" ").replace(/\s+/g, " ") };
  });
}

export function titleCase(text) {
  return String(text || "").toLowerCase().replace(/(^|[\s.(])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase()).replace(/\s+/g, " ").trim();
}

// Glosa útil para una persona: sin códigos, números ni "sin detalle".
export function cleanNote(text) {
  const value = String(text || "").trim();
  if (/^(sin\s|cuenta\b|varios\b)/i.test(value)) return "";
  const words = value.split(/\s+/).filter((word) => !/\d/.test(word));
  return words.some((word) => /\p{L}{4,}/u.test(word)) ? words.join(" ") : "";
}

export function describe(name, note, fallback) {
  const cleanName = titleCase(name);
  const clean = titleCase(cleanNote(note));
  const text = cleanName && clean ? `${cleanName} — ${clean}` : cleanName || clean || (/\p{Ll}/u.test(fallback) ? fallback : titleCase(fallback));
  return text.slice(0, 90).trim();
}

// Comprueba que cada saldo se obtiene del anterior. Devuelve el saldo final o null.
export function closingFromRunningBalance(rows) {
  if (!rows.length) return null;
  const linked = (older, newer) => cents(older.balance) + cents(newer.amount) === cents(newer.balance);
  const newestFirst = rows.every((row, i) => i === 0 || linked(row, rows[i - 1]));
  const oldestFirst = rows.every((row, i) => i === 0 || linked(rows[i - 1], row));
  if (newestFirst && (rows.length > 1 || !oldestFirst)) return rows[0].balance;
  return oldestFirst ? rows.at(-1).balance : null;
}
