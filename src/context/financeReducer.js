// Reducer financiero puro: no depende de React ni del almacenamiento, por lo que
// se puede probar en Node y reutilizar al reintentar guardados tras un conflicto.
import { sanitizeHiddenAnalysisCards } from "../services/financial/analysisCards.js";
import { getLinkableAccounts, getSavingsPlans } from "../services/financial/goals.js";
import { buildStatementTransactions } from "../services/import/statementReview.js";
import { buildEmptyState, buildDemoState } from "../data/mockData.js";
import { buildAccountCreation, buildTransfer, getTransactionBalanceDelta, isAssetAccount, isSavingsAccount, isSpendingAccount } from "../services/financial/ledger.js";
import { getDollarAccounts, isDollarAccount, rebaseAmount, stampBaseAmounts } from "../services/financial/currency.js";
import { localDateString } from "../services/financial/format.js";
import { sanitizeBudget, sanitizeBudgetLink } from "../services/financial/budgets.js";
import { buildCategories, categoryUsage, CATEGORY_NAME_MAX, isDefaultCategory, nextCustomColor, normalizeCategoryName } from "../services/financial/categories.js";

// El contador evita ids repetidos dentro del mismo milisegundo: dos asientos de un traspaso
// con el mismo id se pisarían al guardarse y los saldos quedarían mal.
let uidCounter = 0;
function uid(prefix) {
  uidCounter += 1;
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}-${uidCounter.toString(36)}`;
}

// Un plan solo se asocia a una cuenta de Ahorros que no use otro plan.
function withPlanAccount(state, payload) {
  if (!("linkedAccountId" in payload)) return payload;
  const valid = getLinkableAccounts(state, payload.id).some((account) => account.id === payload.linkedAccountId);
  return { ...payload, linkedAccountId: valid ? payload.linkedAccountId : null };
}

function money(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

// Ingresos y gastos van a cualquier cuenta menos a Ahorros, que solo admite traspasos.
function acceptsMovements(accounts, accountId) {
  return (accounts || []).some((account) => account.id === accountId && !isSavingsAccount(account));
}

// La cuenta de un presupuesto debe existir y poder pagar (no una tarjeta ni Ahorros).
function withValidAccount(budget, accounts = []) {
  const valid = accounts.some((account) => account.id === budget.accountId && isSpendingAccount(account));
  return valid ? budget : { ...budget, accountId: null };
}

// Con cuentas en dólares la moneda principal no cambia: sus saldos dejarían de tener sentido.
// Sin ellas, todas las cuentas pasan a la nueva moneda conservando su número.
function withProfile(state, changes) {
  const profile = { ...state.profile, ...changes };
  if (profile.currency === state.profile?.currency) return { ...state, profile };
  if (getDollarAccounts(state).length) return { ...state, profile: { ...profile, currency: state.profile.currency } };
  return { ...state, profile, accounts: (state.accounts || []).map((account) => ({ ...account, currency: profile.currency })) };
}

// `action.meta.usdRate`: cotización al momento de la acción. Viaja en la acción para que
// reaplicarla tras un conflicto dé el mismo resultado.
export function financeReducer(state, action) {
  return stampBaseAmounts(state, reduce(state, action), action.meta?.usdRate);
}

function reduce(state, action) {
  switch (action.type) {
    case "LOAD_STATE":
      return action.payload;

    // Carga los datos de demostración. Se usa únicamente si el usuario lo
    // pide explícitamente desde Configuración; nunca al abrir la app.
    case "LOAD_DEMO_DATA": {
      const demo = buildDemoState();
      const demoBackup = state.demoBackup || {
        accounts: state.accounts,
        transactions: state.transactions,
        goals: state.goals,
        debts: state.debts,
        recurringExpenses: state.recurringExpenses,
        recurringIncomes: state.recurringIncomes,
        savingsContributions: state.savingsContributions,
        budgets: state.budgets,
        emergencyFund: state.emergencyFund,
        financialSettings: state.financialSettings,
        sectionGuidesSeen: state.sectionGuidesSeen,
        categories: state.categories,
        customCategories: state.customCategories,
        removedCategoryIds: state.removedCategoryIds,
        paymentMethods: state.paymentMethods,
        processedRequestIds: state.processedRequestIds,
        currencyHistory: state.currencyHistory,
      };
      return {
        ...demo,
        profile: state.profile,
        hiddenAnalysisCards: state.hiddenAnalysisCards || [],
        demoBackup,
      };
    }

    case "RESTORE_USER_DATA":
      return state.demoBackup
        ? { ...state, ...state.demoBackup, demoBackup: null }
        : state;

    // Completa el onboarding: guarda el perfil ingresado y marca
    // onboardingCompleted en true. A partir de aquí la app entra directo.
    case "COMPLETE_ONBOARDING":
      return withProfile(state, { ...action.payload, onboardingCompleted: true });

    // Edición posterior del perfil desde Configuración (no toca los datos
    // financieros, ni el flag de onboarding salvo que se lo pase explícito).
    case "UPDATE_PROFILE":
      return withProfile(state, action.payload);

    case "UPDATE_PROFILE_AND_CURRENCY":
      if (getDollarAccounts(state).length) return state;
      return {
        ...withProfile(state, { ...action.payload.profile, currency: action.payload.currency }),
        currencyHistory: [...(state.currencyHistory || []), {
          from: state.profile.currency,
          to: action.payload.currency,
          strategy: "without_conversion",
          changedAt: new Date().toISOString(),
        }],
      };

    case "CHANGE_CURRENCY_WITHOUT_CONVERSION":
      if (getDollarAccounts(state).length) return state;
      return {
        ...withProfile(state, { currency: action.payload.currency }),
        currencyHistory: [...(state.currencyHistory || []), {
          from: state.profile.currency,
          to: action.payload.currency,
          strategy: "without_conversion",
          changedAt: new Date().toISOString(),
        }],
      };

    case "UPDATE_FINANCIAL_SETTINGS":
      return { ...state, financialSettings: { ...state.financialSettings, ...action.payload } };

    case "SET_PROJECTION_SETTINGS":
      return {
        ...state,
        financialSettings: {
          ...state.financialSettings,
          projection: { ...state.financialSettings?.projection, ...action.payload },
        },
      };

    // Categorías propias del usuario. El nombre no puede repetirse dentro del mismo tipo.
    case "ADD_CATEGORY": {
      const name = String(action.payload?.name || "").trim().replace(/\s+/g, " ").slice(0, CATEGORY_NAME_MAX);
      const type = action.payload?.type === "ingreso" ? "ingreso" : "gasto";
      if (!name) return state;
      const duplicated = state.categories.some((category) => category.type === type && normalizeCategoryName(category.name) === normalizeCategoryName(name));
      if (duplicated) return state;
      const custom = state.customCategories || [];
      const category = { id: action.payload?.id || uid("cat"), name, type, essential: false, color: nextCustomColor(custom), custom: true };
      const customCategories = [...custom, category];
      return { ...state, customCategories, categories: buildCategories(customCategories, state.removedCategoryIds || []) };
    }

    // No se elimina una categoría que todavía usan movimientos o recurrentes.
    case "DELETE_CATEGORY": {
      const id = action.payload;
      const category = state.categories.find((item) => item.id === id);
      if (!category || category.system || categoryUsage(state, id).total > 0) return state;
      const customCategories = (state.customCategories || []).filter((item) => item.id !== id);
      const removedCategoryIds = isDefaultCategory(id) ? [...new Set([...(state.removedCategoryIds || []), id])] : (state.removedCategoryIds || []);
      return {
        ...state,
        customCategories,
        removedCategoryIds,
        categories: buildCategories(customCategories, removedCategoryIds),
        financialSettings: {
          ...state.financialSettings,
          essentialCategoryIds: (state.financialSettings?.essentialCategoryIds || []).filter((item) => item !== id),
        },
      };
    }

    case "MARK_SECTION_GUIDE_SEEN":
      return {
        ...state,
        sectionGuidesSeen: { ...state.sectionGuidesSeen, [action.payload]: true },
      };

    // Tarjetas de Análisis ocultas: recibe la lista completa elegida.
    case "SET_HIDDEN_ANALYSIS_CARDS": {
      const hiddenAnalysisCards = sanitizeHiddenAnalysisCards(action.payload);
      if (hiddenAnalysisCards.join() === (state.hiddenAnalysisCards || []).join()) return state;
      return { ...state, hiddenAnalysisCards };
    }

    // Borra los datos financieros (cuentas, movimientos, deudas, objetivos)
    // pero conserva el perfil ya configurado por el usuario.
    case "CLEAR_FINANCIAL_DATA":
      return {
        ...state,
        accounts: [],
        transactions: [],
        goals: [],
        debts: [],
        recurringExpenses: [],
        recurringIncomes: [],
        savingsContributions: [],
        budgets: [],
        emergencyFund: { current: 0, monthsTarget: 3, configured: false },
        financialSettings: buildEmptyState().financialSettings,
        demoBackup: null,
      };

    case "ADD_TRANSACTION": {
      const amount = money(action.payload.amount);
      if (!Number.isFinite(amount) || amount <= 0) return state;
      if (!acceptsMovements(state.accounts, action.payload.accountId)) return state;
      const tx = sanitizeBudgetLink({ id: uid("tx"), origin: "user", generated: false, ...action.payload, amount, linkedAccountId: action.payload.accountId }, state.budgets);
      const accounts = (state.accounts || []).map((a) => {
        if (a.id !== tx.accountId) return a;
        return { ...a, balance: money((Number(a.balance) || 0) + getTransactionBalanceDelta(tx)) };
      });
      return { ...state, transactions: [tx, ...(state.transactions || [])], accounts };
    }

    case "ADD_TRANSACTION_WITH_RECURRENCE": {
      const transactionState = financeReducer(state, { type: "ADD_TRANSACTION", payload: action.payload.transaction });
      if (transactionState === state) return state;
      return financeReducer(transactionState, { type: "ADD_RECURRING_ITEM", payload: action.payload.recurrence });
    }

    case "TRANSFER_BETWEEN_ACCOUNTS": {
      // Admite un destino ({ toAccountId, amount }) o varios ({ destinations: [...] }) para
      // repartir desde una cuenta. Es atómico: si un tramo no es válido, no se aplica ninguno.
      const { destinations, ...common } = action.payload;
      const legs = Array.isArray(destinations) ? destinations.map((leg) => ({ ...common, ...leg })) : [common];
      if (!legs.length) return state;
      let next = state;
      for (const leg of legs) {
        const transfer = buildTransfer(leg, next.accounts, uid, leg.createdAt || new Date(), next.profile?.currency);
        if (!transfer) return state;
        next = {
          ...next,
          accounts: next.accounts.map((account) => account.id === transfer.source.id
            ? { ...account, balance: money(account.balance - transfer.amount) }
            : account.id === transfer.destination.id ? { ...account, balance: money(account.balance + transfer.received) } : account),
          transactions: [transfer.incoming, transfer.outgoing, ...next.transactions],
        };
      }
      return next;
    }

    // Guarda de una vez los movimientos confirmados de un extracto. Los ids son estables,
    // así que reintentar (o reaplicar tras un conflicto) nunca duplica movimientos.
    case "IMPORT_STATEMENT": {
      const added = buildStatementTransactions(state, action.payload);
      if (!added.length) return state;
      const deltas = new Map();
      added.forEach((tx) => deltas.set(tx.accountId, (deltas.get(tx.accountId) || 0) + getTransactionBalanceDelta(tx)));
      return {
        ...state,
        accounts: state.accounts.map((account) => deltas.has(account.id) ? { ...account, balance: money((Number(account.balance) || 0) + deltas.get(account.id)) } : account),
        transactions: [...added, ...state.transactions],
      };
    }

    case "DELETE_TRANSFER": {
      // Elimina los dos asientos del traspaso y revierte ambos saldos.
      const legs = state.transactions.filter((t) => t.type === "transferencia" && t.transferGroupId && t.transferGroupId === action.payload);
      if (!legs.length) return state;
      const deltas = new Map();
      legs.forEach((leg) => deltas.set(leg.accountId, (deltas.get(leg.accountId) || 0) + getTransactionBalanceDelta(leg)));
      return {
        ...state,
        accounts: state.accounts.map((account) => deltas.has(account.id) ? { ...account, balance: money(account.balance - deltas.get(account.id)) } : account),
        transactions: state.transactions.filter((t) => !legs.includes(t)),
      };
    }

    case "UPDATE_TRANSACTION": {
      const prev = state.transactions.find((t) => t.id === action.payload.id);
      if (!prev || prev.generated) return state;
      const next = rebaseAmount(prev, { ...prev, ...action.payload, amount: money(action.payload.amount ?? prev.amount), linkedAccountId: action.payload.accountId ?? prev.accountId });
      // En ingresos y gastos el efecto en el saldo se deriva del tipo y el monto;
      // un balanceDelta heredado dejaría el saldo desactualizado tras editar el monto.
      if (next.type === "ingreso" || next.type === "gasto") delete next.balanceDelta;
      Object.assign(next, sanitizeBudgetLink(next, state.budgets));
      if (!(next.amount > 0) || !acceptsMovements(state.accounts, next.accountId)) return state;
      let accounts = state.accounts;
      accounts = accounts.map((a) => {
        let balance = Number(a.balance) || 0;
        if (a.id === prev.accountId) balance -= getTransactionBalanceDelta(prev);
        if (a.id === next.accountId) balance += getTransactionBalanceDelta(next);
        return { ...a, balance: money(balance) };
      });
      return {
        ...state,
        transactions: state.transactions.map((t) => (t.id === next.id ? next : t)),
        accounts,
      };
    }

    case "DELETE_TRANSACTION": {
      const tx = state.transactions.find((t) => t.id === action.payload);
      if (!tx || tx.generated) return state;
      const accounts = state.accounts.map((a) => {
        if (a.id !== tx.accountId) return a;
        return { ...a, balance: money(a.balance - getTransactionBalanceDelta(tx)) };
      });
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.payload), accounts };
    }

    case "CREATE_ACCOUNT":
    case "ADD_ACCOUNT": { // Alias conservado para llamadas de versiones anteriores.
      const requestId = action.payload.requestId;
      if (requestId && (state.processedRequestIds || []).includes(requestId)) return state;
      const { account, openingTransaction } = buildAccountCreation(action.payload, uid, action.payload.createdAt || new Date());
      if (!account.name || (state.accounts || []).some((item) => item.id === account.id)) return state;
      return {
        ...state,
        accounts: [...state.accounts, account],
        transactions: openingTransaction ? [openingTransaction, ...state.transactions] : state.transactions,
        processedRequestIds: requestId ? [...(state.processedRequestIds || []).slice(-99), requestId] : state.processedRequestIds,
      };
    }

    case "UPDATE_ACCOUNT":
    case "UPDATE_ACCOUNT_METADATA":
      return {
        ...state,
        accounts: state.accounts.map((a) => {
          if (a.id !== action.payload.id) return a;
          // La moneda se elige al crear: cambiarla después alteraría el valor de su historial.
          const next = { ...a, ...action.payload, balance: a.balance, currency: a.currency };
          // Una cuenta no se convierte en Ahorros (ni al revés): su historial no cumpliría la regla.
          return isSavingsAccount(next) === isSavingsAccount(a) ? next : { ...next, type: a.type };
        }),
      };

    case "ADJUST_ACCOUNT_BALANCE": {
      const account = state.accounts.find((item) => item.id === action.payload.id);
      if (!account || isSavingsAccount(account)) return state;
      const requested = money(action.payload.balance);
      const nextBalance = account.type === "tarjeta_credito" ? -Math.max(0, requested) : requested;
      const delta = money(nextBalance - (Number(account.balance) || 0));
      if (delta === 0) return state;
      const adjustment = {
        id: uid("tx"),
        type: "ajuste",
        description: `Ajuste de saldo — ${account.name}`,
        amount: Math.abs(delta),
        balanceDelta: delta,
        date: localDateString(),
        category: "ajuste_saldo",
        accountId: account.id,
        linkedAccountId: account.id,
        origin: "balance_adjustment",
        generated: true,
        createdAt: new Date().toISOString(),
      };
      return {
        ...state,
        accounts: state.accounts.map((item) => item.id === account.id ? { ...item, balance: nextBalance } : item),
        transactions: [adjustment, ...state.transactions],
      };
    }

    case "DELETE_ACCOUNT": {
      const linked = state.transactions.filter((transaction) => transaction.accountId === action.payload);
      if (linked.some((transaction) => !transaction.generated)) return state;
      return {
        ...state,
        accounts: state.accounts.filter((a) => a.id !== action.payload),
        transactions: state.transactions.filter((transaction) => transaction.accountId !== action.payload),
        budgets: (state.budgets || []).map((budget) => (budget.accountId === action.payload ? { ...budget, accountId: null } : budget)),
        goals: (state.goals || []).map((goal) => (goal.linkedAccountId === action.payload ? { ...goal, linkedAccountId: null } : goal)),
      };
    }

    case "ADD_RECURRING_ITEM": {
      const collection = action.payload.kind === "ingreso" ? "recurringIncomes" : "recurringExpenses";
      const item = { id: uid("rec"), frequency: "mensual", active: true, ...action.payload };
      delete item.kind;
      return { ...state, [collection]: [...(state[collection] || []), item] };
    }

    case "UPDATE_RECURRING_ITEM": {
      const collection = action.payload.kind === "ingreso" ? "recurringIncomes" : "recurringExpenses";
      const { kind, ...changes } = action.payload;
      return { ...state, [collection]: (state[collection] || []).map((item) => item.id === action.payload.id ? { ...item, ...changes } : item) };
    }

    case "DELETE_RECURRING_ITEM": {
      const collection = action.payload.kind === "ingreso" ? "recurringIncomes" : "recurringExpenses";
      return { ...state, [collection]: (state[collection] || []).filter((item) => item.id !== action.payload.id) };
    }

    // ---- Presupuestos por proyecto o evento ----
    case "ADD_BUDGET": {
      const budget = withValidAccount(sanitizeBudget(action.payload, uid), state.accounts);
      if (!budget.name || (state.budgets || []).some((item) => item.id === budget.id)) return state;
      return { ...state, budgets: [...(state.budgets || []), budget] };
    }

    case "UPDATE_BUDGET": {
      const previous = (state.budgets || []).find((item) => item.id === action.payload.id);
      if (!previous) return state;
      const budget = withValidAccount(sanitizeBudget({ ...previous, ...action.payload, createdAt: previous.createdAt }, uid), state.accounts);
      if (!budget.name) return state;
      // Los gastos de partidas eliminadas quedan en el presupuesto, sin partida.
      const keptItems = new Set(budget.items.map((item) => item.id));
      return {
        ...state,
        budgets: state.budgets.map((item) => (item.id === budget.id ? budget : item)),
        transactions: state.transactions.map((transaction) => (transaction.budgetId === budget.id && transaction.budgetItemId && !keptItems.has(transaction.budgetItemId)
          ? { ...transaction, budgetItemId: null }
          : transaction)),
      };
    }

    case "DELETE_BUDGET":
      if (!(state.budgets || []).some((item) => item.id === action.payload)) return state;
      return {
        ...state,
        budgets: state.budgets.filter((item) => item.id !== action.payload),
        // Los gastos no se borran: solo dejan de pertenecer al presupuesto.
        transactions: state.transactions.map((transaction) => (transaction.budgetId === action.payload ? { ...transaction, budgetId: null, budgetItemId: null } : transaction)),
      };

    case "ADD_GOAL":
      return { ...state, goals: [...state.goals, { id: uid("goal"), current: 0, ...withPlanAccount(state, action.payload) }] };

    case "UPDATE_GOAL":
      return { ...state, goals: state.goals.map((g) => (g.id === action.payload.id ? { ...g, ...withPlanAccount(state, action.payload) } : g)) };

    case "DELETE_GOAL":
      return { ...state, goals: state.goals.filter((g) => g.id !== action.payload) };

    case "ADD_TO_GOAL": {
      const amount = money(action.payload.amount);
      // Con cuenta asociada el avance es su saldo: se aporta con un traspaso.
      if (!(amount > 0) || !getSavingsPlans(state).some((goal) => goal.id === action.payload.id && !goal.account)) return state;
      return {
        ...state,
        goals: state.goals.map((g) => {
          if (g.id !== action.payload.id) return g;
          const target = Math.max(0, Number(g.target) || 0);
          const current = Math.max(0, Number(g.current) || 0);
          return { ...g, current: money(Math.min(target, current + amount)) };
        }),
        savingsContributions: [...(state.savingsContributions || []), { id: uid("saving"), kind: "goal", linkedGoalId: action.payload.id, amount, date: localDateString(), origin: "user" }],
      };
    }

    case "ADD_DEBT":
      return { ...state, debts: [...state.debts, { id: uid("debt"), ...action.payload }] };

    case "UPDATE_DEBT":
      return { ...state, debts: state.debts.map((d) => (d.id === action.payload.id ? { ...d, ...action.payload } : d)) };

    case "DELETE_DEBT":
      return { ...state, debts: state.debts.filter((d) => d.id !== action.payload) };

    case "PAY_DEBT": {
      const debt = state.debts.find((d) => d.id === action.payload.id);
      const amount = Number(action.payload.amount);
      const account = state.accounts.find((a) => a.id === action.payload.accountId && isSpendingAccount(a) && !isDollarAccount(a, state.profile?.currency));
      if (!debt || !account || !Number.isFinite(amount) || amount <= 0) return state;
      const payment = Math.min(
        amount,
        Math.max(0, Number(debt.balance) || 0),
        Math.max(0, Number(account.balance) || 0)
      );
      if (payment <= 0) return state;
      const date = new Date();
      const dateValue =
        date.getFullYear() +
        "-" +
        String(date.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(date.getDate()).padStart(2, "0");
      return {
        ...state,
        debts: state.debts.map((d) => (d.id === debt.id ? { ...d, balance: money(d.balance - payment) } : d)),
        accounts: state.accounts.map((a) => {
          if (a.id === account.id) return { ...a, balance: money(a.balance - payment) };
          if (a.id === debt.linkedAccountId && a.type === "tarjeta_credito") return { ...a, balance: Math.min(0, money(a.balance + payment)) };
          return a;
        }),
        transactions: [
          {
            id: uid("tx"),
            description: "Pago de " + debt.name,
            amount: payment,
            date: dateValue,
            category: "deudas",
            accountId: account.id,
            paymentMethod: "transferencia",
            type: "gasto",
            origin: "debt_payment",
            generated: true,
            linkedDebtId: debt.id,
          },
          ...state.transactions,
        ],
      };
    }

    case "SET_EMERGENCY_FUND":
      return { ...state, emergencyFund: { ...state.emergencyFund, ...action.payload } };

    // El antiguo fondo de emergencia pasa a ser un plan de ahorro con lo que tenía anotado.
    case "CONVERT_EMERGENCY_FUND":
      return {
        ...state,
        goals: [...state.goals, { id: uid("goal"), ...withPlanAccount(state, action.payload) }],
        emergencyFund: { ...state.emergencyFund, current: 0 },
      };

    default:
      return state;
  }
}
