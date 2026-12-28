// Análisis personalizable: qué tarjetas oculta cada usuario y cómo se guardan.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buildEmptyState } from "../src/data/mockData.js";
import { financeReducer } from "../src/context/financeReducer.js";
import { migrateState } from "../src/services/migrations.js";
import { createSupabaseFinanceRepository } from "../src/repositories/supabaseFinanceRepository.js";
import { createSandbox, addUser, rpc } from "./helpers/supabaseSandbox.js";

const hide = (state, payload) => financeReducer(state, { type: "SET_HIDDEN_ANALYSIS_CARDS", payload });

test("por defecto se muestra todo, también en datos guardados antes del cambio", () => {
  assert.deepEqual(buildEmptyState().hiddenAnalysisCards, []);
  assert.deepEqual(migrateState({ accounts: [] }).hiddenAnalysisCards, []);
});

test("se ocultan tarjetas conocidas, sin repetir, y sobreviven a recargar", () => {
  const state = hide(buildEmptyState(), ["insights", "income_statement", "insights", "no-existe"]);
  assert.deepEqual(state.hiddenAnalysisCards, ["income_statement", "insights"]);
  assert.deepEqual(migrateState(JSON.parse(JSON.stringify(state))).hiddenAnalysisCards, ["income_statement", "insights"]);
  // Guardar sin cambios no genera otra escritura.
  assert.equal(hide(state, ["insights", "income_statement"]), state);
  assert.deepEqual(hide(state, []).hiddenAnalysisCards, []);
});

test("las tarjetas unidas solo empiezan ocultas si se habían ocultado todas las que reúnen", () => {
  const hiddenFrom = (list) => migrateState({ accounts: [], hiddenAnalysisCards: list }).hiddenAnalysisCards;
  assert.deepEqual(hiddenFrom(["comparison", "expected_month", "rolling_projection"]), []);
  assert.deepEqual(hiddenFrom(["comparison", "category_trends", "insights"]), ["month_comparison", "insights"]);
  assert.deepEqual(hiddenFrom(["expected_month", "month_end_projection", "rolling_projection"]), ["outlook"]);
  assert.deepEqual(hiddenFrom(["month_comparison", "outlook"]), ["month_comparison", "outlook"]);
});

test("el modo demostración y borrar datos conservan la preferencia", () => {
  const state = hide(buildEmptyState(), ["income_statement"]);
  const demo = financeReducer(state, { type: "LOAD_DEMO_DATA" });
  assert.deepEqual(demo.hiddenAnalysisCards, ["income_statement"]);
  assert.deepEqual(financeReducer(demo, { type: "RESTORE_USER_DATA" }).hiddenAnalysisCards, ["income_statement"]);
  assert.deepEqual(financeReducer(state, { type: "CLEAR_FINANCIAL_DATA" }).hiddenAnalysisCards, ["income_statement"]);
});

// Cliente de Supabase mínimo sobre el Postgres embebido.
function sandboxClient(db, user) {
  return { rpc: async (name, args) => {
    try { return { data: await rpc(db, user, name, args), error: null }; } catch (error) { return { data: null, error }; }
  } };
}

test("Supabase guarda la preferencia por usuario, sin mezclarla entre cuentas", async () => {
  const db = await createSandbox();
  const [ana, beto] = [randomUUID(), randomUUID()];
  await addUser(db, ana);
  await addUser(db, beto);
  const repository = createSupabaseFinanceRepository(sandboxClient(db, ana), ana);
  const previousState = await repository.load();
  assert.deepEqual(previousState.hiddenAnalysisCards, []);
  await repository.apply({ action: {}, previousState, nextState: hide(previousState, ["income_statement", "insights"]) });

  assert.deepEqual((await repository.load()).hiddenAnalysisCards, ["income_statement", "insights"]);
  assert.deepEqual((await createSupabaseFinanceRepository(sandboxClient(db, beto), beto).load()).hiddenAnalysisCards, []);
  await assert.rejects(rpc(db, ana, "save_analysis_preferences", { p_hidden: {} }), (error) => error.code === "22023");
});

test("sin la migración aplicada la app carga igual y avisa al guardar", async () => {
  const state = buildEmptyState();
  const client = { rpc: async (name) => (name.endsWith("analysis_preferences")
    ? { data: null, error: { code: "PGRST202", message: "not found" } }
    : { data: name === "get_finance_state" ? { revision: 1, state } : {}, error: null }) };
  const repository = createSupabaseFinanceRepository(client, "ana");
  const loaded = await repository.load();
  assert.deepEqual(loaded.hiddenAnalysisCards, []);
  await assert.rejects(repository.apply({ action: {}, previousState: loaded, nextState: hide(loaded, ["insights"]) }), /migración/);
});
