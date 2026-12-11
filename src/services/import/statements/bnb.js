import { cents, describe, digits, formatChanged, parseAmount, parseDay, toLines, unbalanced } from "./common.js";

const NAME = "BNB";
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DATE_CELL = /^(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}))?(?:\s+(.+))?$/;

function longDate(text) {
  const match = String(text).match(/(\d{1,2}) de (\p{L}+),? (?:de )?(\d{4})/iu);
  const month = match ? MONTHS.indexOf(match[2].toLowerCase().replace("setiembre", "septiembre")) : -1;
  return month < 0 ? null : `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

const nearest = (anchors, y) => anchors.reduce((best, anchor) => (Math.abs(anchor.y - y) < Math.abs(best.y - y) ? anchor : best));

// Las celdas van centradas: cada bloque de renglones seguidos pertenece a la fila más cercana a su centro.
function descriptionsByRow(lines, anchors) {
  const blocks = [];
  for (const line of lines) {
    const block = blocks.at(-1);
    if (block && line.y - block.at(-1).y <= 8.1) block.push(line);
    else blocks.push([line]);
  }
  const result = new Map(anchors.map((anchor) => [anchor, []]));
  if (blocks.length === anchors.length) blocks.forEach((block) => result.get(nearest(anchors, (block[0].y + block.at(-1).y) / 2)).push(...block));
  else lines.forEach((line) => result.get(nearest(anchors, line.y)).push(line));
  return result;
}

function buildRow({ date, time, amount, lines, reference, voucher }) {
  const title = (lines[0] || "").replace(/\s+-\s+(BNB NET|ATM\/POS|LPZ\/.*|\p{L}+\/AGENCIA.*)$/iu, "").trim();
  const detail = lines.slice(1).join(" ");
  const field = (label) => detail.match(new RegExp(`${label}:\\s*(.*?)(?=\\.?\\s*(?:Nombre(?: \\p{L}+)?:|Banco:|Dato Adicional:|Ciudad:|$))`, "iu"))?.[1]?.trim() || "";
  const number = detail.match(/Cuenta (?:Destino|Origen):\s*(\d{5,})/i)?.[1];
  const name = field("(?:Nombre(?: Originante)?|Nombre Destinatario)") || field("Lugar");
  const note = field("Dato Adicional") || reference;
  const plain = /INTERES/i.test(title) ? "Interés ganado" : /RETENCION IVA/i.test(title) ? "Retención RC-IVA" : /PGO\.SEG/i.test(title) ? "Pago de seguro" : /POR COMPRA/i.test(title) ? "Compra con tarjeta" : /TRANS\. INTERBANC/i.test(title) ? "Transferencia" : title;
  return {
    date, time, amount, balance: null, title, name,
    description: describe(name, note, plain),
    counterpartAccounts: number ? [number] : [],
    paymentMethod: /compra|atm/i.test(lines[0] || "") ? "tarjeta_debito" : /qr/i.test(title) ? "qr" : "transferencia",
    reference: voucher,
  };
}

export function parseBnb(pages) {
  const all = pages.flatMap((page) => page.items);
  const text = all.map((item) => item.text).join(" ");
  const account = text.match(/Número de cuenta:\s*(\d[\d-]{6,})/i);
  const period = text.match(/del (\d{1,2} de \p{L}+,? \d{4}) al (\d{1,2} de \p{L}+,? \d{4})/iu);
  const summary = toLines(pages[0]?.items || []);
  const total = (pattern) => {
    const line = summary.find((item) => pattern.test(item.text));
    return line ? parseAmount(line.items.at(-1).text) : null;
  };
  const balances = summary.filter((line) => /^Saldo al /i.test(line.text)).map((line) => parseAmount(line.items.at(-1).text));
  const debits = total(/^Total de débitos/i);
  const credits = total(/^Total de créditos/i);
  if (!account || !period || balances.length !== 2 || [...balances, debits, credits].some((value) => value === null)) throw formatChanged(NAME);

  const rows = [];
  let section = null;
  for (const page of pages) {
    const lines = toLines(page.items, 1);
    const footer = page.items.find((item) => /^Página \d+ de/i.test(item.text))?.y ?? Infinity;
    // Una misma página puede traer las dos tablas (depósitos y retiros).
    const parts = [];
    const heads = page.items.filter((item) => /^(Débitos|Créditos)$/i.test(item.text)).sort((a, b) => a.y - b.y);
    if (section && page.items.some((item) => DATE_CELL.test(item.text)) && (!heads.length || page.items.some((item) => DATE_CELL.test(item.text) && item.y < heads[0].y))) parts.push({ ...section, top: 75 });
    heads.forEach((amount) => {
      const near = (pattern) => page.items.find((item) => pattern.test(item.text) && Math.abs(item.y - amount.y) < 8);
      const head = { sign: /^D/i.test(amount.text) ? -1 : 1, amount, detail: near(/^Descripción/i), reference: near(/^Referencia/i) };
      if (!head.detail || !head.reference) throw formatChanged(NAME);
      section = head;
      parts.push({ ...head, top: amount.y + 5 });
    });
    parts.forEach((part, index) => {
      const closing = lines.find((line) => line.y > part.top && /^Total (depósitos|retiros)/i.test(line.text))?.y ?? Infinity;
      const bottom = Math.min(closing - 2, footer - 2, (parts[index + 1]?.top ?? Infinity) - 30);
      // Algunas celdas llegan unidas ("30/11/2026 23:59 PAGO DE INTERES"): se separan aquí.
      const items = page.items.filter((item) => item.y > part.top && item.y < bottom && !/^(Fecha|Hora)$/i.test(item.text)).flatMap((item) => {
        const cell = item.x < part.detail.x - 4 && item.text.match(DATE_CELL);
        return cell?.[3] ? [{ ...item, text: `${cell[1]} ${cell[2] || ""}` }, { ...item, x: part.detail.x, text: cell[3] }] : [item];
      });
      const anchors = items.filter((item) => Math.abs(item.x2 - part.amount.x2) < 6 && item.x > part.reference.x + 70 && /^[\d,]+\.\d{2}$/.test(item.text)).sort((a, b) => a.y - b.y);
      if (!anchors.length) return;
      const inDetail = toLines(items.filter((item) => item.x >= part.detail.x - 4 && item.x < part.reference.x - 4), 1);
      const details = descriptionsByRow(inDetail, anchors);
      const cells = (filter) => {
        const map = new Map(anchors.map((anchor) => [anchor, []]));
        toLines(items.filter(filter), 1).forEach((line) => map.get(nearest(anchors, line.y)).push(line.text));
        return (anchor) => map.get(anchor).join(" ");
      };
      const when = cells((item) => item.x < part.detail.x - 4);
      const refs = cells((item) => item.x >= part.reference.x - 4 && item.x2 < part.amount.x2 - 6);
      anchors.forEach((anchor) => {
        const date = parseDay(when(anchor));
        if (!date) throw formatChanged(NAME);
        const ref = refs(anchor);
        const voucher = ref.match(/1P[A-Z]?[A-Z0-9]*\d{5,}/)?.[0] || "";
        rows.push(buildRow({ date, time: when(anchor).match(/\b\d{2}:\d{2}\b/)?.[0] || "", amount: part.sign * parseAmount(anchor.text), lines: details.get(anchor).map((line) => line.text), reference: ref.replace(voucher, "").trim(), voucher }));
      });
    });
  }
  const sum = (sign) => rows.filter((row) => Math.sign(row.amount) === sign).reduce((acc, row) => acc + Math.abs(cents(row.amount)), 0);
  if (sum(1) !== cents(credits) || sum(-1) !== cents(debits) || cents(balances[0]) + sum(1) - sum(-1) !== cents(balances[1])) throw unbalanced(NAME);
  return {
    bank: "bnb", bankName: NAME, accountNumber: digits(account[1]), currency: /D[OÓ]LARES/i.test(summary.find((line) => /^Moneda/i.test(line.text))?.text || "") ? "USD" : "BOB",
    from: longDate(period[1]), to: longDate(period[2]), closingBalance: balances[1], rows: rows.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
  };
}
