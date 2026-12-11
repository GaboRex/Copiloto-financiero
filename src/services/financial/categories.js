// Categorías personalizables: las predeterminadas (CATEGORIES) menos las que el
// usuario eliminó, más las que creó. `state.categories` siempre es el resultado
// derivado; lo que se guarda son `customCategories` y `removedCategoryIds`.
import { CATEGORIES } from "../../data/mockData.js";

const CUSTOM_COLORS = ["#3D7A72", "#C1892E", "#8C6BAE", "#B85C7A", "#5C8A72", "#D08C3E", "#6B4A3A", "#A63D2C"];
export const CATEGORY_NAME_MAX = 40;

const DEFAULT_IDS = new Set(CATEGORIES.map((category) => category.id));

export function isDefaultCategory(id) {
  return DEFAULT_IDS.has(id);
}

// Solo se aceptan categorías de ingreso o gasto creadas por el usuario, con nombre.
export function sanitizeCustomCategories(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((item) => item && typeof item.id === "string" && !DEFAULT_IDS.has(item.id) && !seen.has(item.id)
    && (item.type === "gasto" || item.type === "ingreso") && String(item.name || "").trim())
    .map((item) => {
      seen.add(item.id);
      return { id: item.id, name: String(item.name).trim().slice(0, CATEGORY_NAME_MAX), type: item.type, essential: false, color: item.color || CUSTOM_COLORS[0], custom: true };
    });
}

export function sanitizeRemovedCategoryIds(list) {
  if (!Array.isArray(list)) return [];
  // Las categorías de sistema (p. ej. saldo inicial) no se pueden quitar.
  const system = new Set(CATEGORIES.filter((category) => category.system).map((category) => category.id));
  return [...new Set(list.filter((id) => typeof id === "string" && DEFAULT_IDS.has(id) && !system.has(id)))];
}

export function buildCategories(customCategories = [], removedCategoryIds = []) {
  const removed = new Set(removedCategoryIds);
  return [...CATEGORIES.filter((category) => !removed.has(category.id)), ...customCategories];
}

// Movimientos, recurrentes y gastos esenciales que todavía usan la categoría.
export function categoryUsage(state, categoryId) {
  const transactions = (state.transactions || []).filter((transaction) => transaction.category === categoryId).length;
  const recurring = [...(state.recurringExpenses || []), ...(state.recurringIncomes || [])].filter((item) => item.category === categoryId).length;
  return { transactions, recurring, total: transactions + recurring };
}

export function nextCustomColor(customCategories = []) {
  return CUSTOM_COLORS[customCategories.length % CUSTOM_COLORS.length];
}

export function normalizeCategoryName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
}
