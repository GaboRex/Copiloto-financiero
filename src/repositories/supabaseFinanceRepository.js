import { buildEmptyState } from "../data/mockData.js";
import { migrateState } from "../services/migrations.js";
import { RepositoryError } from "./contracts.js";
import { compareFinanceStates } from "../services/import/localMigration.js";
import { applyServerBalances, buildFinanceChanges, isEmptyChange } from "./stateDiff.js";

function operationId() {
  return globalThis.crypto?.randomUUID?.() || `operation-${Date.now()}-${Math.random()}`;
}

function translate(error, fallback) {
  if (error?.code === "PGRST301" || error?.message?.toLowerCase().includes("jwt")) return new RepositoryError("session_expired", "Tu sesión venció. Inicia sesión otra vez.", error);
  // PT409 (desde 202612110002); 40001 si la migración aún no se aplicó.
  if (error?.code === "PT409" || error?.code === "40001") return new RepositoryError("conflict", "Tus datos cambiaron en otro dispositivo. Recarga antes de volver a guardar.", error);
  if (error?.message?.toLowerCase().includes("fetch") || error?.message?.toLowerCase().includes("network")) return new RepositoryError("offline", "No hay conexión. Conservamos los cambios visibles para que puedas reintentarlos.", error);
  return new RepositoryError("remote_error", fallback, error);
}

// Las categorías se guardan aparte (RPC de 202612110001_custom_categories.sql).
function categoryPayload(state) {
  return { p_custom: state?.customCategories || [], p_removed: state?.removedCategoryIds || [] };
}

function categoriesChanged(previous, next) {
  return JSON.stringify(categoryPayload(previous)) !== JSON.stringify(categoryPayload(next));
}

function translateCategoryError(error) {
  if (error?.code === "23503") return new RepositoryError("remote_error", "No se puede eliminar una categoría que tiene movimientos.", error);
  if (error?.code === "PGRST202" || error?.code === "42883") return new RepositoryError("remote_error", "Falta aplicar la migración de categorías en Supabase.", error);
  return translate(error, "No pudimos guardar las categorías.");
}

// Tarjetas ocultas de Análisis (RPC de 202612240002_analysis_preferences.sql).
function hiddenCards(state) {
  return state?.hiddenAnalysisCards || [];
}

function translateAnalysisError(error) {
  if (error?.code === "PGRST202" || error?.code === "42883") return new RepositoryError("remote_error", "Falta aplicar la migración de Análisis en Supabase.", error);
  return translate(error, "No pudimos guardar tu selección de Análisis.");
}

export function createSupabaseFinanceRepository(client, userId) {
  if (!client || !userId) throw new TypeError("El repositorio remoto necesita cliente y usuario.");
  let revision = 0;
  return {
    mode: "supabase",
    async load() {
      const [{ data, error }, categories, analysis] = await Promise.all([client.rpc("get_finance_state"), client.rpc("get_category_settings"), client.rpc("get_analysis_preferences")]);
      if (error) throw translate(error, "No pudimos cargar tu información.");
      revision = Number(data?.revision) || 0;
      // Si la migración de categorías aún no se aplicó, se usan las predeterminadas.
      const categoryState = categories?.error ? {} : (categories?.data || {});
      return migrateState({ ...(data?.state || buildEmptyState()), ...categoryState, hiddenAnalysisCards: analysis?.data?.hiddenCards });
    },
    // Envía solo las diferencias. El servidor devuelve la nueva revisión y los
    // saldos oficiales calculados desde el libro, que reemplazan a los locales.
    async apply({ action, previousState, nextState }) {
      if (categoriesChanged(previousState, nextState)) {
        const { error } = await client.rpc("save_category_settings", categoryPayload(nextState));
        if (error) throw translateCategoryError(error);
      }
      if (hiddenCards(previousState).join() !== hiddenCards(nextState).join()) {
        const { error } = await client.rpc("save_analysis_preferences", { p_hidden: hiddenCards(nextState) });
        if (error) throw translateAnalysisError(error);
      }
      const changes = buildFinanceChanges(previousState, nextState);
      if (isEmptyChange(changes)) return nextState;
      const { data, error } = await client.rpc("apply_finance_changes", {
        p_changes: changes,
        p_expected_revision: revision,
        p_operation_id: action?.meta?.operationId || operationId(),
      });
      if (error) throw translate(error, "No pudimos guardar los cambios.");
      revision = Number(data?.revision) || revision + 1;
      return applyServerBalances(nextState, data?.balances);
    },
    async hasRemoteData() {
      const { data, error } = await client.rpc("has_finance_data");
      if (error) throw translate(error, "No pudimos comprobar tus datos guardados.");
      return Boolean(data);
    },
    async getImportStatus(fingerprint) {
      if (!fingerprint) return null;
      const { data, error } = await client.rpc("get_local_import_status", { p_fingerprint: fingerprint });
      if (error) throw translate(error, "No pudimos comprobar una importación anterior.");
      return data || null;
    },
    async importLocal(localState, migrationId, fingerprint) {
      const { data, error } = await client.rpc("import_local_finance_state", {
        p_state: migrateState(localState), p_migration_id: migrationId, p_fingerprint: fingerprint,
      });
      if (error) throw translate(error, "No pudimos importar todos tus datos. Puedes reintentarlo sin duplicarlos.");
      revision = Number(data?.revision) || revision;
      const local = migrateState(localState);
      if (local.customCategories.length || local.removedCategoryIds.length) {
        const saved = await client.rpc("save_category_settings", categoryPayload(local));
        if (saved.error) throw translateCategoryError(saved.error);
      }
      // Es solo una preferencia visual: si falla, no invalida la importación de los datos.
      const analysis = local.hiddenAnalysisCards.length
        ? await client.rpc("save_analysis_preferences", { p_hidden: local.hiddenAnalysisCards })
        : await client.rpc("get_analysis_preferences");
      const state = migrateState({ ...data?.state, customCategories: local.customCategories, removedCategoryIds: local.removedCategoryIds, hiddenAnalysisCards: analysis?.data?.hiddenCards });
      return { ...data, state, verification: compareFinanceStates(localState, state) };
    },
    async exportData() {
      const { data, error } = await client.rpc("get_finance_state");
      if (error) throw translate(error, "No pudimos preparar la exportación.");
      return data?.state || buildEmptyState();
    },
  };
}
