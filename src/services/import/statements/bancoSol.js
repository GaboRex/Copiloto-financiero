import { closingFromRunningBalance, describe, digits, formatChanged, parseAmount, parseDay, toLines, unbalanced } from "./common.js";

const NAME = "Banco Sol";

// Tabla: fecha (y hora debajo) | descripción | monto con signo | saldo. El encabezado solo sale en la primera página.
export function parseBancoSol(pages) {
  const all = pages.flatMap((page) => page.items);
  const text = all.map((item) => item.text).join(" ");
  const monto = all.find((item) => item.text === "Monto");
  const saldo = all.find((item) => item.text === "Saldo");
  const detalle = all.find((item) => item.text.startsWith("Descripción"));
  const account = text.match(/Cuenta:\s*(\d[\d-]{6,})/);
  const period = text.match(/Del\s+(\d{2}\/\d{2}\/\d{4})\s+al\s+(\d{2}\/\d{2}\/\d{4})/i);
  if (!monto || !saldo || !detalle || !account || !period) throw formatChanged(NAME);

  const rows = [];
  pages.forEach((page) => {
    const footer = page.items.find((item) => /bancosol\.com\.bo/i.test(item.text))?.y ?? Infinity;
    const top = page.items.includes(monto) ? monto.y + 2 : 0;
    const items = page.items.filter((item) => item.y > top && item.y < footer - 2);
    const amounts = items.filter((item) => item.x >= monto.x - 8 && item.x < saldo.x - 8 && /^[+-]\s*Bs/i.test(item.text)).sort((a, b) => a.y - b.y);
    amounts.forEach((anchor, index) => {
      const end = amounts[index + 1]?.y ?? Infinity;
      const mine = items.filter((item) => item.y >= anchor.y - 2 && item.y < end - 2);
      const dateText = mine.filter((item) => item.x < detalle.x - 8).map((item) => item.text).join(" ");
      const balance = mine.find((item) => item.x >= saldo.x - 8);
      const lines = toLines(mine.filter((item) => item.x >= detalle.x - 8 && item.x < monto.x - 8));
      const date = parseDay(dateText);
      const value = parseAmount(anchor.text, ",");
      if (!date || !balance || value === null || !lines.length) throw formatChanged(NAME);
      const detail = lines.slice(1).map((line) => line.text).join(" ");
      const title = lines[0].text;
      // "Beneficiario: 123-000-1 Nombre" o "Remitente: Nombre Cuenta:123 Banco: ... Glosa: ..."
      const party = detail.match(/(?:Beneficiario|Remitente):\s*(?:(\d[\d-]{5,})\s+)?(.*?)(?=\s*(?:Cuenta:|Banco:|Glosa:|$))/i);
      const number = party?.[1] || detail.match(/Cuenta:\s*(\d{5,})/i)?.[1];
      const note = detail.match(/Glosa:\s*(.*)$/i)?.[1];
      rows.push({
        date,
        time: dateText.match(/\b\d{2}:\d{2}\b/)?.[0] || "",
        amount: value,
        balance: parseAmount(balance.text, ","),
        title,
        name: party?.[2]?.trim() || "",
        description: describe(party?.[2], note, title),
        counterpartAccounts: number ? [digits(number)] : [],
        paymentMethod: /qr/i.test(title) ? "qr" : /compra|contact/i.test(title) ? "tarjeta_debito" : "transferencia",
        reference: "",
      });
    });
  });
  const closingBalance = closingFromRunningBalance(rows);
  if (rows.length && closingBalance === null) throw unbalanced(NAME);
  return {
    bank: "sol", bankName: NAME, accountNumber: digits(account[1]), currency: /d[oó]lares/i.test(text.slice(0, 400)) ? "USD" : "BOB",
    from: parseDay(period[1]), to: parseDay(period[2]), closingBalance, rows,
  };
}
