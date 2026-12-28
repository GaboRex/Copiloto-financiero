// Cotización del dólar: la fuente es de terceros, así que se prueba también con datos rotos.
import test from "node:test";
import assert from "node:assert/strict";
import { bestRates, fmtReading, isStale, joinBankNames, parseDollarRates } from "../src/services/market/dollarRates.js";

const HEADER = "timestamp,bank,buy,sell,official";
const NIGHT = "2026-12-27T19:08:02-04:00";
const csv = (...rows) => [HEADER, ...rows].join("\n");
const latest = [`${NIGHT},BCB,,,11.68`, `${NIGHT},BCP,11.18,11.98,`, `${NIGHT},BISA,10.98,11.91,`, `${NIGHT},BancoSol,10.51,11.93,11.68`, `${NIGHT},Fortaleza,11.38,11.98,11.68`, `${NIGHT},Parallel,11.87,11.90,`];

test("usa la última lectura y separa bancos, oficial y paralelo", () => {
  const rates = parseDollarRates(csv(...latest, "2026-12-27T07:07:35-04:00,BISA,10.90,11.50,"));
  assert.equal(rates.at, Date.parse(NIGHT));
  assert.deepEqual(rates.banks.map((bank) => bank.name), ["BISA", "BancoSol", "Fortaleza", "BCP"]);
  assert.equal(rates.official, 11.68);
  assert.deepEqual(rates.parallel, { buy: 11.87, sell: 11.9 });
});

test("el más barato para comprar ignora al paralelo aunque sea menor", () => {
  const { toBuy, toSell } = bestRates(parseDollarRates(csv(...latest)).banks);
  assert.deepEqual(toBuy, { rate: 11.91, names: ["BISA"] });
  assert.deepEqual(toSell, { rate: 11.38, names: ["Fortaleza"] });
});

test("los empates se nombran sin elegir uno al azar", () => {
  const { toBuy } = bestRates([{ name: "A", buy: 1, sell: 2 }, { name: "B", buy: 1, sell: 2 }]);
  assert.equal(joinBankNames(toBuy.names), "A y B");
  assert.equal(joinBankNames(["A", "B", "C"]), "A y 2 más");
});

test("descarta valores vacíos, invertidos o absurdos", () => {
  const rates = parseDollarRates(csv(...latest, `${NIGHT},BNB,1.09,1.19,`, `${NIGHT},FIE,,11.2,`, `${NIGHT},Prodem,12.5,11.1,`, `${NIGHT},Ganadero,abc,11,`));
  assert.equal(bestRates(rates.banks).toBuy.rate, 11.91);
  assert.deepEqual(rates.missing, ["BNB", "FIE", "Ganadero", "Prodem"]);
});

test("menciona los bancos ausentes solo si aparecieron en la última semana", () => {
  const rates = parseDollarRates(csv("2026-12-01T07:00:00-04:00,FIE,10.9,11.9,", "2026-12-25T19:07:54-04:00,BNB,10.88,11.98,", ...latest));
  assert.deepEqual(rates.missing, ["BNB"]);
});

test("si la última lectura no trae bancos, usa la anterior", () => {
  assert.equal(parseDollarRates(csv(...latest, "2026-12-28T07:07:00-04:00,BCB,,,11.70")).at, Date.parse(NIGHT));
});

test("un formato desconocido devuelve null", () => {
  for (const text of ["", null, "<html>404</html>", "fecha,banco\n1,2", HEADER]) assert.equal(parseDollarRates(text), null);
});

test("la fecha se muestra en hora de Bolivia y avisa si es vieja", () => {
  const at = Date.parse(NIGHT);
  assert.equal(fmtReading(at, Date.parse("2026-12-28T01:00:00Z")), "hoy, 19:08");
  assert.equal(fmtReading(at, Date.parse("2026-12-28T12:00:00Z")), "ayer, 19:08");
  assert.match(fmtReading(at, Date.parse("2026-12-31T12:00:00Z")), /^27 dic, 19:08$/);
  assert.equal(isStale(at, at + 24 * 3600000), false);
  assert.equal(isStale(at, at + 48 * 3600000), true);
});
