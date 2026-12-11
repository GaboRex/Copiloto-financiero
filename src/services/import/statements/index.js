import { parseBancoSol } from "./bancoSol.js";
import { parseBisa } from "./bisa.js";
import { parseBnb } from "./bnb.js";
import { formatChanged, StatementError } from "./common.js";

export const SUPPORTED_BANKS = ["Banco Sol", "BNB", "BISA"];

// Reconoce el banco por marcas propias del documento y devuelve el extracto verificado.
export function parseStatement(pages) {
  const text = pages.flatMap((page) => page.items).map((item) => item.text).join(" ");
  if (!text.trim()) throw new StatementError("no_text", "Este PDF es una imagen y no podemos leer su texto. Descarga el extracto original desde la app de tu banco.");
  const parser = /bancosol\.com\.bo/i.test(text) ? parseBancoSol
    : /www\.bnb\.com\.bo/i.test(text) ? parseBnb
      : /Caja \/ Secuencia/i.test(text) && /D[eé]bito (Bs|USD|\$)/i.test(text) ? parseBisa
        : null;
  if (!parser) throw new StatementError("unknown_bank", "No reconocemos este extracto. Por ahora leemos los PDF de Banco Sol, BNB y BISA.");
  const statement = parser(pages);
  if (statement.currency !== "BOB") throw new StatementError("currency", "Por ahora solo leemos extractos en bolivianos.");
  const inRange = (row) => row.date >= statement.from && row.date <= statement.to;
  if (!statement.from || !statement.to || !statement.rows.every(inRange)) throw formatChanged(statement.bankName);
  if (!statement.rows.length) throw new StatementError("empty", "El extracto no tiene movimientos en esas fechas.");
  return statement;
}
