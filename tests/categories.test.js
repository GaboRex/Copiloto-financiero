// Categorías personalizables: alta, baja protegida y persistencia en Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { buildEmptyState } from "../src/data/mockData.js";
import { financeReducer } from "../src/context/financeReducer.js";
import { migrateState } from "../src/services/migrations.js";
import { createSandbox, addUser, rpc } from "./helpers/supabaseSandbox.js";

test("Vivienda se muestra como Alquiler, también en datos guardados antes del cambio", () => {
  const legacy = { categories: [{ id: "vivienda", name: "Vivienda", type: "gasto", essential: true }] };
  assert.equal(migrateState(legacy).categories.find((category) => category.id === "vivienda").name, "Alquiler");
});

test("se crean categorías propias sin repetir nombres del mismo tipo", () => {
  let state = buildEmptyState();
  state = financeReducer(state, { type: "ADD_CATEGORY", payload: { name: "  Mascotas ", type: "gasto" } });
  state = financeReducer(state, { type: "ADD_CATEGORY", payload: { name: "mascotas", type: "gasto" } });
  state = financeReducer(state, { type: "ADD_CATEGORY", payload: { name: "Alquiler", type: "gasto" } });
  assert.equal(state.customCategories.length, 1);
  assert.equal(state.categories.filter((category) => category.name === "Mascotas").length, 1);
  // Sobrevive a guardar y volver a cargar.
  assert.ok(migrateState(JSON.parse(JSON.stringify(state))).categories.some((category) => category.name === "Mascotas"));
});

test("no se elimina una categoría con movimientos; sin ellos sí", () => {
  let state = buildEmptyState();
  state = { ...state, transactions: [{ id: "t1", type: "gasto", amount: 10, category: "salud", accountId: "a", date: "2026-12-01" }] };
  assert.equal(financeReducer(state, { type: "DELETE_CATEGORY", payload: "salud" }), state);
  assert.equal(financeReducer(state, { type: "DELETE_CATEGORY", payload: "saldo_inicial" }), state);
  const next = financeReducer(state, { type: "DELETE_CATEGORY", payload: "educacion" });
  assert.ok(!next.categories.some((category) => category.id === "educacion"));
  assert.deepEqual(next.removedCategoryIds, ["educacion"]);
  assert.ok(!migrateState(JSON.parse(JSON.stringify(next))).categories.some((category) => category.id === "educacion"));
});

test("Supabase guarda las categorías y rechaza quitar una en uso", async () => {
  const db = await createSandbox();
  const user = randomUUID();
  await addUser(db, user);
  await rpc(db, user, "apply_finance_changes", {
    p_changes: { upsert: { accounts: [{ id: "bank", name: "Banco", type: "ahorro" }], transactions: [{ id: "t1", type: "gasto", amount: 5, category: "salud", accountId: "bank", date: "2026-12-01" }] } },
    p_expected_revision: 0, p_operation_id: "seed",
  });
  const custom = [{ id: "cat-1", name: "Mascotas", type: "gasto", color: "#3D7A72", extra: "x" }];
  const saved = await rpc(db, user, "save_category_settings", { p_custom: custom, p_removed: ["educacion"] });
  assert.deepEqual(saved, { customCategories: [{ id: "cat-1", name: "Mascotas", type: "gasto", color: "#3D7A72" }], removedCategoryIds: ["educacion"] });
  await assert.rejects(rpc(db, user, "save_category_settings", { p_custom: custom, p_removed: ["educacion", "salud"] }), (error) => error.code === "23503");
  assert.deepEqual((await rpc(db, user, "get_category_settings")).removedCategoryIds, ["educacion"]);
});
