import test from "node:test";
import assert from "node:assert/strict";
import { parseStatement } from "../src/services/import/statements/index.js";
import { bankBalanceToday, fingerprint, guessAccount, reviewStatement, transferWarning } from "../src/services/import/statementReview.js";
import { financeReducer } from "../src/context/financeReducer.js";
import { buildFinanceChanges } from "../src/repositories/stateDiff.js";
import { buildEmptyState } from "../src/data/mockData.js";
import { addUser, createSandbox, rpc } from "./helpers/supabaseSandbox.js";

// Todos los datos son inventados; solo se reproduce la disposición de cada banco.
const at = (y, x, x2, text) => ({ y, x, x2, text });
const page = (items) => ({ width: 612, items });

function sol({ lastBalance = "Bs 900,00" } = {}) {
  return [
    page([
      at(33, 439, 590, "11 Diciembre de 2026 | 09:29 Hrs."), at(103, 260, 351, "(Bolivianos)"), at(129, 214, 397, "Del 01/12/2026 al 11/12/2026"),
      at(178, 360, 397, "Cuenta:"), at(178, 454, 533, "1000001-000-001"),
      at(267, 53, 127, "Fecha y hora"), at(267, 158, 328, "Descripción de la transacción"), at(267, 417, 453, "Monto"), at(267, 491, 523, "Saldo"),
      at(303, 53, 103, "10/12/2026"), at(314, 53, 78, "16:22"), at(303, 158, 252, "Transferencia via QR"), at(303, 417, 459, "-Bs 80,00"), at(303, 491, 544, lastBalance),
      at(321, 158, 371, "Beneficiario: 2000002-000-002 Pérez Soto"), at(333, 158, 252, "Ana"),
      at(736, 241, 341, "www.bancosol.com.bo"),
    ]),
    page([
      at(33, 439, 590, "11 Diciembre de 2026 | 09:29 Hrs."),
      at(78, 53, 103, "09/12/2026"), at(89, 53, 78, "14:44"), at(78, 158, 235, "Transacción ACH"), at(78, 417, 476, "-Bs 1.020,00"), at(78, 491, 544, "Bs 980,00"),
      at(96, 158, 412, "Beneficiario: Tienda Uno S.r.l. Cuenta:3000000003 Banco:"), at(108, 158, 402, "Bie - Banco Fie Glosa: Parqueo 00037 Tk"),
      at(137, 53, 103, "07/12/2026"), at(148, 53, 78, "15:43"), at(137, 158, 235, "Transacción ACH"), at(137, 417, 464, "+Bs 500,00"), at(137, 491, 544, "Bs 2.000,00"),
      at(155, 158, 412, "Remitente: Luis Rojas Cuenta: 5000000005 Banco:bisa"),
      at(736, 241, 341, "www.bancosol.com.bo"),
    ]),
  ];
}

function bisa() {
  const row = (y, date, seq, title, info, amount, debit, balance) => [
    at(y, 39, 78, date), at(y, 201, 245, seq), at(y, 262, 312, title),
    ...info.map((text, i) => at(y + i * 10, 324, 400, text)),
    debit ? at(y, 432, 452.9, amount) : at(y, 484, 502.4, amount), at(y, 529, 557.9, balance),
  ];
  return [page([
    at(146, 37, 121, "Número de cuenta"), at(164, 37, 93, "5000000005"), at(222, 32, 157, "05/12/2026 - 11/12/2026"),
    at(268, 193, 253, "Caja / Secuencia"), at(268, 262, 304, "Descripción"), at(268, 324, 403, "Información adicional"), at(268, 418, 453, "Débito Bs"), at(268, 465, 502.4, "Crédito Bs"), at(268, 527, 557.9, "Saldo Bs"),
    ...row(282, "07/12/2026", "111", "Transferencia a otro banco QR", ["6666000000001,Banco", "credito,20150000000000,J", "uan Prueba,Sin detalle"], "-50.00", true, "1,450.00"),
    ...row(325, "09/12/2026", "222", "Retiro en POS ATC", ["POLLOS PRUEBA", "Tarjeta:400000XXXXXX00", "00 Importe:60.00 -"], "-60.00", true, "1,390.00"),
    ...row(378, "09/12/2026", "333", "Transferencia de Terceros QR", ["6666000000002,Banco", "Bisa S.A.,SOTO PEREZ", "MARIA,Sin definir"], "12.00", false, "1,402.00"),
  ])];
}

function bnb({ debits = "254.06" } = {}) {
  const head = (y, amountLabel) => [at(y, 33, 69, "Fecha Hora"), at(y, 68.6, 106, "Descripción"), at(y, 455, 474, "Referencia"), at(y, 553, 580.5, amountLabel)];
  return [
    page([
      at(168, 439, 518, "www.bnb.com.bo"), at(322, 36, 269, "del 01 de noviembre, 2026 al 30 de noviembre, 2026"), at(322, 343, 489, "Número de cuenta: 150-0000001"),
      at(389, 34, 69, "Moneda"), at(389, 295, 350, "BOLIVIANOS"), at(406, 34, 174, "Saldo al 01 de noviembre, 2026"), at(406, 315, 350, "1,000.00"),
      at(424, 34, 107, "Total de débitos"), at(424, 316, 350, debits), at(442, 34, 111, "Total de créditos"), at(442, 313, 350, "1,000.44"),
      at(478, 34, 175, "Saldo al 30 de noviembre, 2026"), at(478, 312, 350, "1,746.38"),
    ]),
    page([
      ...head(114, "Créditos"),
      at(133.9, 33, 86, "30/11/2026 18:40"), at(126.3, 68.6, 268, "ABONO EN CUENTA POR TRANS. INTERBANC. - BNB NET"), at(133.9, 68.6, 405, "Cuenta Origen: 5000000005. Nombre Originante: PERSONA DE PRUEBA. Banco: BANCO"), at(141.5, 68.6, 201, "BISA. Dato Adicional: SIN DETALLE"), at(133.9, 461, 497, "1P60000001"), at(133.9, 553, 580.3, "1,000.00"),
      at(155, 33, 230, "30/11/2026 23:59 PAGO DE INTERES - LPZ/AGENCIA CENTRAL"), at(155, 461, 498, "1PAT600002"), at(155, 566, 580.6, "0.44"),
      at(175, 33, 97, "Total depósitos"), at(175, 545, 580.3, "1,000.44"),
      ...head(214, "Débitos"),
      at(231, 33, 67, "02/11/2026"), at(238.6, 33, 49, "21:36"), at(234.8, 68.6, 215, "DEB.CTA.P/PGO.SEG. - LPZ/AGENCIA CENTRAL"), at(234.8, 494, 531, "1PA2000003"), at(234.8, 563, 580.3, "19.00"),
      at(252.2, 33, 67, "05/11/2026"), at(259.8, 33, 49, "13:46"), at(248.4, 68.6, 247, "DEBITO EN CUENTA POR TRANS. INTERBANC. - BNB NET"), at(256, 68.6, 449, "Cuenta Destino: 700000007. Nombre: JUAN EJEMPLO. Banco: BANCO UNION. Dato Adicional: PAGO"), at(263.6, 68.6, 92, "TORTA"), at(256, 494, 530, "1P00000004"), at(256, 562, 580.3, "35.00"),
      at(276, 33, 67, "08/11/2026"), at(283.5, 33, 49, "10:44"), at(276, 68.6, 212, "DEBITO EN CUENTA POR COMPRA - ATM/POS"), at(283.5, 68.6, 187, "Lugar:HOTEL FICTICIO Ciudad: LA PAZ"), at(279.8, 455, 532, "60000000001PA8000005"), at(279.8, 559, 580.3, "200.00"),
      at(297, 33, 67, "30/11/2026"), at(304.6, 33, 50, "23:59"), at(300.8, 68.6, 199, "RETENCION IVA - LPZ/AGENCIA CENTRAL"), at(300.8, 494, 531, "1PAT600002"), at(300.8, 566, 580.3, "0.06"),
      at(320, 33, 84, "Total retiros"), at(320, 547, 580.1, debits),
    ]),
  ];
}

function baseState() {
  const state = buildEmptyState();
  return {
    ...state,
    accounts: [
      { id: "acc-sol", name: "Banco Sol", type: "ahorro", balance: 1000, currency: "BOB" },
      { id: "acc-bisa", name: "BISA", type: "ahorro", balance: 500, currency: "BOB" },
      { id: "acc-tc", name: "Tarjeta", type: "tarjeta_credito", balance: -100, currency: "BOB" },
    ],
    transactions: [],
  };
}

test("lee Banco Sol: montos con coma, filas en dos páginas y contraparte", () => {
  const result = parseStatement(sol());
  assert.equal(result.bank, "sol");
  assert.equal(result.accountNumber, "1000001000001");
  assert.equal(result.closingBalance, 900);
  assert.deepEqual(result.rows.map((row) => [row.date, row.time, row.amount]), [["2026-12-10", "16:22", -80], ["2026-12-09", "14:44", -1020], ["2026-12-07", "15:43", 500]]);
  assert.equal(result.rows[0].description, "Pérez Soto Ana");
  assert.equal(result.rows[0].paymentMethod, "qr");
  assert.equal(result.rows[1].description, "Tienda Uno S.R.L. — Parqueo Tk");
  assert.deepEqual(result.rows[2].counterpartAccounts, ["5000000005"]);
});

test("lee BISA: débitos, créditos y nombre partido en renglones", () => {
  const result = parseStatement(bisa());
  assert.equal(result.accountNumber, "5000000005");
  assert.deepEqual(result.rows.map((row) => row.amount), [-50, -60, 12]);
  assert.deepEqual(result.rows.map((row) => row.description), ["Juan Prueba", "Pollos Prueba", "Soto Perez Maria"]);
  assert.equal(result.rows[1].paymentMethod, "tarjeta_debito");
  assert.equal(result.closingBalance, 1402);
});

test("lee BNB: depósitos y retiros con celdas centradas", () => {
  const result = parseStatement(bnb());
  assert.equal(result.accountNumber, "1500000001");
  assert.deepEqual([result.from, result.to, result.closingBalance], ["2026-11-01", "2026-11-30", 1746.38]);
  const of = (amount) => result.rows.find((row) => row.amount === amount);
  assert.deepEqual(of(1000).counterpartAccounts, ["5000000005"]);
  assert.equal(of(0.44).description, "Interés ganado");
  assert.equal(of(-0.06).description, "Retención RC-IVA");
  assert.equal(of(-19).description, "Pago de seguro");
  assert.equal(of(-35).description, "Juan Ejemplo — Pago Torta");
  assert.equal(of(-200).description, "Hotel Ficticio");
  assert.deepEqual([of(-35).date, of(-35).time], ["2026-11-05", "13:46"]);
});

test("rechaza extractos que no cuadran, desconocidos o escaneados", () => {
  assert.throws(() => parseStatement(sol({ lastBalance: "Bs 901,00" })), { code: "unbalanced" });
  assert.throws(() => parseStatement(bnb({ debits: "255.06" })), { code: "unbalanced" });
  assert.throws(() => parseStatement([page([at(10, 10, 50, "Otro banco")])]), { code: "unknown_bank" });
  assert.throws(() => parseStatement([page([])]), { code: "no_text" });
});

test("marca lo ya registrado uno a uno y lo anterior al saldo inicial", () => {
  const state = { ...baseState(), transactions: [
    { id: "t1", type: "gasto", description: "Cena", amount: 80, date: "2026-12-09", category: "alimentacion", accountId: "acc-sol" },
    { id: "ini", type: "ingreso", description: "Saldo inicial", amount: 1000, date: "2026-12-08", origin: "initial_balance", generated: true, accountId: "acc-sol" },
  ] };
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol");
  assert.deepEqual(items.map((item) => item.status), ["registered", "new", "before_baseline"]);
  assert.deepEqual(items.map((item) => item.selected), [false, true, false]);
  assert.equal(items[0].matchedDescription, "Cena");
});

test("dos pagos iguales no se confunden con un solo registro manual", () => {
  const statement = { bank: "bnb", from: "2026-11-01", to: "2026-11-30", rows: ["09:31", "17:46"].map((time, i) => ({ date: "2026-11-20", time, amount: -19.5, balance: null, reference: `1P${i}`, name: "", title: "x", description: "x", counterpartAccounts: [], paymentMethod: "qr" })) };
  const state = { ...baseState(), transactions: [{ id: "t1", type: "gasto", description: "Sticker", amount: 19.5, date: "2026-11-20", accountId: "acc-sol" }] };
  assert.deepEqual(reviewStatement(state, statement, "acc-sol").items.map((item) => item.status).sort(), ["new", "registered"]);
});

test("aprende la categoría de movimientos anteriores del mismo contacto", () => {
  const state = { ...baseState(), transactions: [{ id: "t1", type: "gasto", description: "Tienda Uno S.r.l. — Otra cosa", amount: 5, date: "2026-11-01", category: "compras", accountId: "acc-bisa" }] };
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol");
  assert.equal(items[1].category, "compras");
  assert.equal(reviewStatement(baseState(), parseStatement(sol()), "acc-sol").items[1].category, "transporte");
});

test("importar es idempotente y cuadra los saldos", () => {
  const state = baseState();
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol");
  const action = { type: "IMPORT_STATEMENT", payload: { accountId: "acc-sol", items } };
  const once = financeReducer(state, action);
  assert.equal(once.accounts[0].balance, 400);
  assert.equal(once.transactions.length, 3);
  assert.equal(financeReducer(once, action), once);
  assert.ok(reviewStatement(once, parseStatement(sol()), "acc-sol").items.every((item) => item.status === "registered" && !item.selected));
  // Los movimientos importados se pueden eliminar y volver a importar.
  const removed = financeReducer(once, { type: "DELETE_TRANSACTION", payload: items[0].id });
  assert.equal(removed.accounts[0].balance, 480);
  assert.equal(reviewStatement(removed, parseStatement(sol()), "acc-sol").items[0].status, "new");
});

test("un traspaso entre cuentas propias se propone una vez y no es gasto ni ingreso", () => {
  const known = { [fingerprint("5000000005")]: "acc-bisa" };
  const state = baseState();
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol", known);
  assert.equal(items[2].transferAccountId, "acc-bisa");
  const next = financeReducer(state, { type: "IMPORT_STATEMENT", payload: { accountId: "acc-sol", items: [items[2]] } });
  assert.deepEqual(next.accounts.map((account) => account.balance), [1500, 0, -100]);
  assert.ok(next.transactions.every((tx) => tx.type === "transferencia"));
  assert.equal(reviewStatement(next, parseStatement(sol()), "acc-sol", known).items[2].status, "registered");
  // En el extracto del BISA, la otra mitad ya figura como registrada.
  const other = { bank: "bisa", from: "2026-12-05", to: "2026-12-11", rows: [{ date: "2026-12-07", time: "", amount: -500, balance: 0, reference: "9", name: "", title: "x", description: "x", counterpartAccounts: [], paymentMethod: "qr" }] };
  assert.equal(reviewStatement(next, other, "acc-bisa").items[0].status, "registered");
  const undone = financeReducer(next, { type: "DELETE_TRANSFER", payload: items[2].id });
  assert.deepEqual(undone.accounts.map((account) => account.balance), [1000, 500, -100]);
});

test("avisa si la otra cuenta ya registró el mismo dinero y no acepta traspasos desde una tarjeta", () => {
  const state = { ...baseState(), transactions: [{ id: "t", type: "gasto", description: "Envío", amount: 500, date: "2026-12-07", accountId: "acc-bisa" }] };
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol");
  assert.match(transferWarning(state, items[2], "acc-bisa"), /Envío/);
  const invalid = financeReducer(state, { type: "IMPORT_STATEMENT", payload: { accountId: "acc-sol", items: [{ ...items[2], transferAccountId: "acc-tc" }] } });
  assert.equal(invalid, state);
});

test("reconoce la cuenta por su nombre y compara con el saldo del banco", () => {
  const state = { ...baseState(), transactions: [{ id: "t", type: "gasto", description: "Hoy", amount: 10, date: "2026-12-12", accountId: "acc-sol" }] };
  assert.equal(guessAccount(state, parseStatement(sol()), {}), "acc-sol");
  assert.equal(guessAccount(state, parseStatement(sol()), { [fingerprint("1000001000001")]: "acc-bisa" }), "acc-bisa");
  assert.equal(bankBalanceToday(state, "acc-sol", parseStatement(sol())), 890);
});

test("la importación se guarda en la base de datos y puede rehacerse", async () => {
  const db = await createSandbox();
  const user = "11111111-1111-4111-8111-111111111111";
  await addUser(db, user);
  let revision = Number((await rpc(db, user, "get_finance_state")).revision) || 0;
  let previous = buildEmptyState();
  const save = async (next, operation) => {
    const result = await rpc(db, user, "apply_finance_changes", { p_changes: buildFinanceChanges(previous, next), p_expected_revision: revision, p_operation_id: operation });
    revision = Number(result.revision);
    previous = next;
    return result.balances;
  };
  let state = financeReducer(previous, { type: "ADD_ACCOUNT", payload: { id: "acc-sol", name: "Banco Sol", type: "ahorro", balance: 1000, createdAt: "2026-12-01T12:00:00Z" } });
  state = financeReducer(state, { type: "ADD_ACCOUNT", payload: { id: "acc-bisa", name: "BISA", type: "ahorro", balance: 700, createdAt: "2026-12-01T12:00:00Z" } });
  await save(state, "a1");
  const { items } = reviewStatement(state, parseStatement(sol()), "acc-sol", { [fingerprint("5000000005")]: "acc-bisa" });
  const action = { type: "IMPORT_STATEMENT", payload: { accountId: "acc-sol", items } };
  const imported = financeReducer(state, action);
  let balances = await save(imported, "a2");
  assert.deepEqual([Number(balances["acc-sol"]), Number(balances["acc-bisa"])], [400, 200]);
  await save(financeReducer(imported, { type: "DELETE_TRANSACTION", payload: items[0].id }), "a3");
  balances = await save(financeReducer(previous, action), "a4");
  assert.equal(Number(balances["acc-sol"]), 400);
  await db.close();
});
