import { closingFromRunningBalance, describe, digits, formatChanged, parseAmount, parseDay, toLines, unbalanced } from "./common.js";

const NAME = "Banco BISA";

// La columna es angosta: si un renglón es una sola palabra muy larga, el banco la partió sin espacio.
function joinWrapped(lines) {
  return lines.reduce((text, line) => {
    if (!text) return line;
    const previous = text.split("\n").at(-1);
    const broken = !/\s/.test(previous) && previous.length >= 22;
    return `${text}${broken ? "" : " "}\n${line}`;
  }, "").replace(/\n/g, "").replace(/\s+/g, " ").trim();
}

function readParty(title, detail) {
  // "referencia,Banco,[cuenta,]Nombre,glosa" en transferencias.
  const parts = detail.split(",").map((part) => part.trim());
  if (parts.length >= 4 && /^\d+$/.test(parts[0])) {
    const hasAccount = /^\d{6,}$/.test(parts[2]);
    const at = hasAccount ? 3 : 2;
    return { name: parts[at], note: parts.slice(at + 1).join(" "), accounts: [parts[0], ...(hasAccount ? [parts[2]] : [])] };
  }
  const shop = detail.match(/^(.*?)\s*Tarjeta:/i)?.[1];
  if (shop) return { name: shop.replace(/\s+BO$/i, ""), note: "", accounts: [] };
  return { name: "", note: "", accounts: (detail.match(/\d{8,}/g) || []) };
}

export function parseBisa(pages) {
  const all = pages.flatMap((page) => page.items);
  const text = all.map((item) => item.text).join(" ");
  const column = (label) => all.find((item) => item.text === label);
  const head = { secuencia: column("Caja / Secuencia"), titulo: column("Descripción"), info: column("Información adicional"), debito: column("Débito Bs"), credito: column("Crédito Bs"), saldo: column("Saldo Bs") };
  const period = text.match(/(\d{2}\/\d{2}\/\d{4})\s*-\s*(\d{2}\/\d{2}\/\d{4})/);
  const label = column("Número de cuenta");
  // El dato está justo debajo de su etiqueta.
  const account = label && all.filter((item) => Math.abs(item.x - label.x) < 10 && item.y > label.y && item.y < label.y + 40).sort((a, b) => a.y - b.y)[0];
  if (Object.values(head).some((item) => !item) || !period || digits(account?.text).length < 6) throw formatChanged(NAME);

  const right = (item, header) => Math.abs(item.x2 - header.x2) < 8;
  const rows = [];
  for (const page of pages) {
    const header = page.items.find((item) => item.text === "Saldo Bs");
    const items = page.items.filter((item) => !header || item.y > header.y + 2);
    const balances = items.filter((item) => right(item, head.saldo) && /^-?[\d,]+\.\d{2}$/.test(item.text)).sort((a, b) => a.y - b.y);
    balances.forEach((anchor, index) => {
      const end = balances[index + 1]?.y ?? Infinity;
      const mine = items.filter((item) => item.y >= anchor.y - 2 && item.y < end - 2);
      const between = (from, to) => mine.filter((item) => item.x >= from.x - 4 && item.x < to.x - 4);
      const first = mine.filter((item) => Math.abs(item.y - anchor.y) <= 2);
      const amount = first.find((item) => (right(item, head.debito) || right(item, head.credito)) && /\d\.\d{2}$/.test(item.text));
      const date = parseDay(first.sort((a, b) => a.x - b.x)[0]?.text);
      if (!amount || !date) throw formatChanged(NAME);
      const value = Math.abs(parseAmount(amount.text));
      const title = toLines(between(head.titulo, head.info)).map((line) => line.text).join(" ");
      const detail = joinWrapped(toLines(between(head.info, head.debito)).map((line) => line.text));
      const party = readParty(title, detail);
      rows.push({
        date,
        time: "",
        amount: right(amount, head.debito) ? -value : value,
        balance: parseAmount(anchor.text),
        title,
        name: party.name,
        description: describe(party.name, party.note, title),
        counterpartAccounts: party.accounts,
        paymentMethod: /qr/i.test(title) ? "qr" : /pos\b/i.test(title) ? "tarjeta_debito" : "transferencia",
        reference: digits(between(head.secuencia, head.titulo).map((item) => item.text).join("")),
      });
    });
  }
  const closingBalance = closingFromRunningBalance(rows);
  if (rows.length && closingBalance === null) throw unbalanced(NAME);
  return {
    bank: "bisa", bankName: NAME, accountNumber: digits(account.text), currency: "BOB",
    from: parseDay(period[1]), to: parseDay(period[2]), closingBalance, rows,
  };
}
