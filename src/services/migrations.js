import { buildEmptyState } from "../data/mockData.js";
import { sanitizeHiddenAnalysisCards } from "./financial/analysisCards.js";
import { baseCurrency, normalizeAccountCurrency } from "./financial/currency.js";
import { buildCategories, sanitizeCustomCategories, sanitizeRemovedCategoryIds } from "./financial/categories.js";

export const CURRENT_SCHEMA_VERSION = 2;

// Las predeterminadas siempre salen de CATEGORIES (así un cambio de nombre, como
// Vivienda → Alquiler, llega también a datos guardados). Estados antiguos sin
// customCategories conservan las categorías propias que tuvieran en `categories`.
function categorySettings(savedState) {
  const custom = sanitizeCustomCategories(savedState.customCategories ?? (savedState.categories || []).filter((item) => item?.custom));
  const removed = sanitizeRemovedCategoryIds(savedState.removedCategoryIds);
  return { customCategories: custom, removedCategoryIds: removed, categories: buildCategories(custom, removed) };
}

export function migrateState(savedState) {
  const empty = buildEmptyState();
  if (!savedState) return empty;
  const transactions = (savedState.transactions || []).map((transaction) => ({
    origin: "user",
    generated: false,
    linkedAccountId: transaction.accountId || null,
    recurringId: null,
    ...transaction,
  }));
  const accounts = (savedState.accounts || []).map((account) => normalizeAccountCurrency({
    creditLimit: null,
    statementDay: null,
    paymentDay: null,
    minimumPayment: null,
    rate: null,
    ...account,
  }, baseCurrency(savedState)));
  const recurringExpenses = (savedState.recurringExpenses || []).map((item) => ({
    frequency: "mensual",
    nextDate: null,
    active: true,
    ...item,
  }));
  const debts = (savedState.debts || []).map((debt) => ({ linkedAccountId: null, ...debt }));
  return {
    ...empty,
    ...savedState,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: { ...empty.profile, ...(savedState.profile || {}) },
    accounts,
    transactions,
    goals: (savedState.goals || []).map((goal) => ({ linkedAccountId: null, ...goal })),
    ...categorySettings(savedState),
    recurringExpenses,
    debts,
    recurringIncomes: (savedState.recurringIncomes || []).map((item) => ({ frequency: "mensual", active: true, ...item })),
    savingsContributions: savedState.savingsContributions || [],
    budgets: (savedState.budgets || []).map((budget) => ({ status: "active", note: "", startDate: null, endDate: null, accountId: null, ...budget, items: (budget.items || []).map((item) => ({ note: "", links: [], ...item })) })),
    processedRequestIds: savedState.processedRequestIds || [],
    currencyHistory: savedState.currencyHistory || [],
    emergencyFund: { ...empty.emergencyFund, ...(savedState.emergencyFund || {}) },
    financialSettings: {
      ...empty.financialSettings,
      ...(savedState.financialSettings || {}),
      projection: { ...empty.financialSettings.projection, ...(savedState.financialSettings?.projection || {}) },
    },
    sectionGuidesSeen: savedState.sectionGuidesSeen || {},
    hiddenAnalysisCards: sanitizeHiddenAnalysisCards(savedState.hiddenAnalysisCards),
  };
}
