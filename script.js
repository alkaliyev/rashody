"use strict";

const STORAGE_KEY = "rashody.expenses.v1";
const BUDGET_STORAGE_KEY = "rashody.budget.v1";
const CATEGORY_NAMES = ["Еда", "Транспорт", "Дом", "Рассрочки", "Другое"];
const CATEGORIES = new Set(CATEGORY_NAMES);
const MONTH_NAMES = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

const form = document.querySelector("#expense-form");
const formTitle = document.querySelector("#form-title");
const expenseSubmit = document.querySelector("#expense-submit");
const cancelEditButton = document.querySelector("#cancel-edit");
const amountInput = document.querySelector("#amount");
const categoryInput = document.querySelector("#category");
const dateInput = document.querySelector("#date");
const commentInput = document.querySelector("#comment");
const amountError = document.querySelector("#amount-error");
const dateError = document.querySelector("#date-error");
const commentError = document.querySelector("#comment-error");
const expenseList = document.querySelector("#expense-list");
const emptyState = document.querySelector("#empty-state");
const monthTotal = document.querySelector("#month-total");
const monthBudgetStatus = document.querySelector("#month-budget-status");
const monthBudgetLabel = document.querySelector("#month-budget-label");
const monthBudgetBalance = document.querySelector("#month-budget-balance");
const reportPeriod = document.querySelector("#report-period");
const reportTotal = document.querySelector("#report-total");
const reportComparison = document.querySelector("#report-comparison");
const reportCategoryList = document.querySelector("#report-category-list");
const reportCategoryEmpty = document.querySelector("#report-category-empty");
const reportCopyButton = document.querySelector("#report-copy");
const reportCopyStatus = document.querySelector("#report-copy-status");
const categoryTotalOutputs = {
  Еда: document.querySelector("#category-total-food"),
  Транспорт: document.querySelector("#category-total-transport"),
  Дом: document.querySelector("#category-total-home"),
  Рассрочки: document.querySelector("#category-total-installments"),
  Другое: document.querySelector("#category-total-other"),
};
const categoryLimitOutputs = {
  Еда: document.querySelector("#category-limit-food"),
  Транспорт: document.querySelector("#category-limit-transport"),
  Дом: document.querySelector("#category-limit-home"),
  Рассрочки: document.querySelector("#category-limit-installments"),
  Другое: document.querySelector("#category-limit-other"),
};
const categoryRemainingOutputs = {
  Еда: document.querySelector("#category-remaining-food"),
  Транспорт: document.querySelector("#category-remaining-transport"),
  Дом: document.querySelector("#category-remaining-home"),
  Рассрочки: document.querySelector("#category-remaining-installments"),
  Другое: document.querySelector("#category-remaining-other"),
};
const categoryStatusLabels = {
  Еда: document.querySelector("#category-status-label-food"),
  Транспорт: document.querySelector("#category-status-label-transport"),
  Дом: document.querySelector("#category-status-label-home"),
  Рассрочки: document.querySelector("#category-status-label-installments"),
  Другое: document.querySelector("#category-status-label-other"),
};
const budgetForm = document.querySelector("#budget-form");
const budgetTotal = document.querySelector("#budget-total");
const budgetFields = {
  Еда: {
    input: document.querySelector("#budget-food"),
    error: document.querySelector("#budget-food-error"),
  },
  Транспорт: {
    input: document.querySelector("#budget-transport"),
    error: document.querySelector("#budget-transport-error"),
  },
  Дом: {
    input: document.querySelector("#budget-home"),
    error: document.querySelector("#budget-home-error"),
  },
  Рассрочки: {
    input: document.querySelector("#budget-installments"),
    error: document.querySelector("#budget-installments-error"),
  },
  Другое: {
    input: document.querySelector("#budget-other"),
    error: document.querySelector("#budget-other-error"),
  },
};

let expenses = loadExpenses();
let budgetLimits = loadBudgetLimits();
let editingExpenseId = null;

dateInput.value = getLocalDateValue(new Date());
fillBudgetInputs();
render();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const amount = parseAmount(amountInput.value);
  if (amount === null) {
    showAmountError("Введите целую сумму больше нуля");
    amountInput.focus();
    return;
  }

  if (!dateInput.value) {
    showFieldError(dateInput, dateError, "Укажите дату траты");
    dateInput.focus();
    return;
  }

  if (dateInput.value > getLocalDateValue(new Date())) {
    showFieldError(dateInput, dateError, "Дата не может быть в будущем");
    dateInput.focus();
    return;
  }

  const rawComment = commentInput.value;
  if ((rawComment.length > 0 && rawComment.trim() === "") || rawComment.length > 120) {
    showFieldError(commentInput, commentError, "Комментарий: от 1 до 120 символов без одних пробелов");
    commentInput.focus();
    return;
  }

  clearAmountError();
  clearFieldError(dateInput, dateError);
  clearFieldError(commentInput, commentError);

  const expense = {
    id: editingExpenseId || createId(),
    amount,
    category: CATEGORIES.has(categoryInput.value) ? categoryInput.value : "Другое",
    date: dateInput.value,
    comment: commentInput.value.trim(),
  };

  if (editingExpenseId) {
    const expenseIndex = expenses.findIndex((item) => item.id === editingExpenseId);
    if (expenseIndex === -1) {
      leaveEditMode();
      return;
    }

    expenses[expenseIndex] = expense;
  } else {
    expenses.unshift(expense);
  }

  saveExpenses();
  render();

  if (editingExpenseId) {
    leaveEditMode();
  } else {
    clearExpenseFields();
  }
});

amountInput.addEventListener("input", () => {
  if (amountError.textContent) {
    clearAmountError();
  }
});

dateInput.addEventListener("input", () => clearFieldError(dateInput, dateError));
commentInput.addEventListener("input", () => clearFieldError(commentInput, commentError));

cancelEditButton.addEventListener("click", () => {
  leaveEditMode();
});

expenseList.addEventListener("click", (event) => {
  const actionButton = event.target.closest("button[data-action]");
  if (!actionButton || !expenseList.contains(actionButton)) {
    return;
  }

  const expense = expenses.find((item) => item.id === actionButton.dataset.expenseId);
  if (!expense) {
    return;
  }

  if (actionButton.dataset.action === "edit") {
    startEditing(expense);
    return;
  }

  if (actionButton.dataset.action === "delete") {
    deleteExpense(expense);
  }
});

budgetForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const nextLimits = {};
  let firstInvalidInput = null;

  CATEGORY_NAMES.forEach((category) => {
    const field = budgetFields[category];
    const limit = parseBudgetLimit(field.input.value);

    if (limit === null) {
      showFieldError(field.input, field.error, "Введите целую сумму от нуля");
      firstInvalidInput ||= field.input;
      return;
    }

    clearFieldError(field.input, field.error);
    nextLimits[category] = limit;
  });

  if (firstInvalidInput) {
    firstInvalidInput.focus();
    return;
  }

  const nextTotal = CATEGORY_NAMES.reduce((sum, category) => sum + nextLimits[category], 0);
  if (!Number.isSafeInteger(nextTotal)) {
    const firstField = budgetFields[CATEGORY_NAMES[0]];
    showFieldError(firstField.input, firstField.error, "Сумма лимитов слишком большая");
    firstField.input.focus();
    return;
  }

  budgetLimits = nextLimits;
  saveBudgetLimits();
  fillBudgetInputs();
  render();
});

CATEGORY_NAMES.forEach((category) => {
  const field = budgetFields[category];
  field.input.addEventListener("input", () => {
    if (field.error.textContent) {
      clearFieldError(field.input, field.error);
    }
  });
});

reportCopyButton.addEventListener("click", async () => {
  try {
    await copyText(getMonthlyReportText());
    reportCopyStatus.textContent = "Отчёт скопирован";
  } catch {
    reportCopyStatus.textContent = "Не удалось скопировать отчёт";
  }
});

function parseAmount(value) {
  const normalized = value.replace(/\s/g, "");

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const amount = Number(normalized);
  return !Number.isNaN(amount) && Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function parseBudgetLimit(value) {
  const normalized = value.replace(/\s/g, "");

  if (normalized === "") {
    return 0;
  }

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const limit = Number(normalized);
  return !Number.isNaN(limit) && Number.isSafeInteger(limit) && limit >= 0 ? limit : null;
}

function formatMoney(amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return "0 ₸";
  }

  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
}

function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}г.` : "";
}

function getLocalDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadExpenses() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) {
      return [];
    }

    return stored.filter(isValidExpense);
  } catch {
    return [];
  }
}

function loadBudgetLimits() {
  const emptyLimits = Object.fromEntries(CATEGORY_NAMES.map((category) => [category, 0]));

  try {
    const stored = JSON.parse(localStorage.getItem(BUDGET_STORAGE_KEY) || "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
      return emptyLimits;
    }

    CATEGORY_NAMES.forEach((category) => {
      if (Number.isSafeInteger(stored[category]) && stored[category] >= 0) {
        emptyLimits[category] = stored[category];
      }
    });
  } catch {
    return emptyLimits;
  }

  return emptyLimits;
}

function isValidExpense(expense) {
  return Boolean(
    expense
      && typeof expense.id === "string"
      && Number.isSafeInteger(expense.amount)
      && expense.amount > 0
      && CATEGORIES.has(expense.category)
      && /^\d{4}-\d{2}-\d{2}$/.test(expense.date)
      && typeof expense.comment === "string"
  );
}

function saveExpenses() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
}

function saveBudgetLimits() {
  localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(budgetLimits));
}

function render() {
  expenseList.replaceChildren();
  emptyState.hidden = expenses.length > 0;

  const fragment = document.createDocumentFragment();
  expenses.forEach((expense) => fragment.append(createExpenseItem(expense)));
  expenseList.append(fragment);

  const totals = getCurrentMonthTotals();
  monthTotal.value = formatMoney(totals.total);
  monthTotal.textContent = monthTotal.value;

  CATEGORY_NAMES.forEach((category) => {
    const formattedTotal = formatMoney(totals.byCategory[category]);
    const formattedLimit = formatMoney(budgetLimits[category]);
    const difference = budgetLimits[category] - totals.byCategory[category];
    const isOverrun = difference < 0;
    const formattedRemaining = formatMoney(Math.abs(difference));
    const statusLabel = categoryStatusLabels[category];

    categoryTotalOutputs[category].value = formattedTotal;
    categoryTotalOutputs[category].textContent = formattedTotal;
    categoryLimitOutputs[category].value = formattedLimit;
    categoryLimitOutputs[category].textContent = formattedLimit;
    categoryRemainingOutputs[category].value = formattedRemaining;
    categoryRemainingOutputs[category].textContent = formattedRemaining;
    statusLabel.textContent = isOverrun ? "Перерасход:" : "Осталось";
    statusLabel.parentElement.classList.toggle("bg-error-container", isOverrun);
    statusLabel.parentElement.classList.toggle("text-on-error-container", isOverrun);
    statusLabel.parentElement.classList.toggle("font-extrabold", isOverrun);
    statusLabel.classList.toggle("text-on-surface-variant", !isOverrun);
    statusLabel.classList.toggle("text-on-error-container", isOverrun);
  });

  renderBudgetTotal();
  renderMonthBudgetBalance(totals.total);
  renderMonthlyReport(totals);
}

function fillBudgetInputs() {
  CATEGORY_NAMES.forEach((category) => {
    budgetFields[category].input.value = formatMoney(budgetLimits[category]).replace(" ₸", "");
  });
}

function renderBudgetTotal() {
  const formattedTotal = formatMoney(getBudgetTotal());
  budgetTotal.value = formattedTotal;
  budgetTotal.textContent = formattedTotal;
}

function renderMonthBudgetBalance(expensesTotal) {
  const difference = getBudgetTotal() - expensesTotal;
  const isOverrun = difference < 0;
  const formattedBalance = formatMoney(Math.abs(difference));

  monthBudgetLabel.textContent = isOverrun ? "Перерасход бюджета:" : "Остаток бюджета";
  monthBudgetBalance.value = formattedBalance;
  monthBudgetBalance.textContent = formattedBalance;
  monthBudgetStatus.classList.toggle("border-outline-variant", !isOverrun);
  monthBudgetStatus.classList.toggle("bg-primary-container", !isOverrun);
  monthBudgetStatus.classList.toggle("text-on-primary-container", !isOverrun);
  monthBudgetStatus.classList.toggle("border-error", isOverrun);
  monthBudgetStatus.classList.toggle("bg-error-container", isOverrun);
  monthBudgetStatus.classList.toggle("text-on-error-container", isOverrun);
}

function getBudgetTotal() {
  return CATEGORY_NAMES.reduce((sum, category) => sum + budgetLimits[category], 0);
}

function renderMonthlyReport(currentTotals) {
  const now = new Date();
  const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousTotal = getMonthTotals(previousMonth.getFullYear(), previousMonth.getMonth()).total;
  const difference = currentTotals.total - previousTotal;
  const formattedTotal = formatMoney(currentTotals.total);

  reportPeriod.textContent = `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
  reportTotal.value = formattedTotal;
  reportTotal.textContent = formattedTotal;
  reportCopyStatus.textContent = "";
  renderReportCategories(currentTotals.byCategory);

  if (difference > 0) {
    reportComparison.textContent = `На ${formatMoney(difference)} больше, чем в прошлом месяце`;
    return;
  }

  if (difference < 0) {
    reportComparison.textContent = `На ${formatMoney(Math.abs(difference))} меньше, чем в прошлом месяце`;
    return;
  }

  reportComparison.textContent = "Столько же, сколько в прошлом месяце";
}

function renderReportCategories(totalsByCategory) {
  const topCategories = CATEGORY_NAMES
    .map((category, index) => ({ category, index, total: totalsByCategory[category] }))
    .filter((item) => item.total > 0)
    .sort((first, second) => second.total - first.total || first.index - second.index)
    .slice(0, 3);

  reportCategoryList.replaceChildren();
  reportCategoryList.hidden = topCategories.length === 0;
  reportCategoryEmpty.hidden = topCategories.length > 0;

  const fragment = document.createDocumentFragment();
  topCategories.forEach((item) => {
    const listItem = document.createElement("li");
    listItem.textContent = `${item.category} — ${formatMoney(item.total)}`;
    fragment.append(listItem);
  });
  reportCategoryList.append(fragment);
}

function getMonthlyReportText() {
  const categoryLines = reportCategoryList.hidden
    ? [reportCategoryEmpty.textContent]
    : Array.from(reportCategoryList.children, (item, index) => `${index + 1}. ${item.textContent}`);

  return [
    `Отчёт за ${reportPeriod.textContent.toLowerCase()}`,
    `Итог: ${reportTotal.textContent}`,
    "Самые затратные категории:",
    ...categoryLines,
    reportComparison.textContent,
  ].join("\n");
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.append(textArea);
  textArea.select();

  const copied = document.execCommand("copy");
  textArea.remove();

  if (!copied) {
    throw new Error("Copy is not supported");
  }
}

function createExpenseItem(expense) {
  const item = document.createElement("li");
  item.className = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-[5px] rounded-large border border-outline-variant bg-surface p-4 shadow-level-1";

  const category = document.createElement("p");
  category.className = "m-0 font-extrabold";
  category.textContent = expense.category;

  const amount = document.createElement("p");
  amount.className = "m-0 font-extrabold whitespace-nowrap";
  amount.textContent = formatMoney(expense.amount);

  const date = document.createElement("p");
  date.className = "m-0 text-body-small text-on-surface-variant";
  date.textContent = formatDate(expense.date);

  item.append(category, amount, date);

  if (expense.comment) {
    const comment = document.createElement("p");
    comment.className = "col-span-full m-0 text-body-small text-on-surface [overflow-wrap:anywhere]";
    comment.textContent = expense.comment;
    item.append(comment);
  }

  const actions = document.createElement("div");
  actions.className = "col-span-full mt-[7px] grid grid-cols-2 gap-2";
  actions.append(
    createExpenseActionButton("Изменить", "edit", expense),
    createExpenseActionButton("Удалить", "delete", expense)
  );
  item.append(actions);

  return item;
}

function createExpenseActionButton(text, action, expense) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.dataset.action = action;
  button.dataset.expenseId = expense.id;
  button.className = action === "delete"
    ? "min-h-12 w-full cursor-pointer rounded-extra-large border border-error bg-surface px-[10px] text-label-medium font-extrabold text-error hover:bg-error-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-error/25 focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px active:bg-error-container motion-reduce:active:translate-y-0"
    : "min-h-12 w-full cursor-pointer rounded-extra-large border border-outline bg-surface px-[10px] text-label-medium font-extrabold text-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/25 focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:translate-y-px active:bg-outline-variant motion-reduce:active:translate-y-0";
  button.setAttribute("aria-label", `${text} трату ${expense.category} ${formatMoney(expense.amount)}`);
  return button;
}

function startEditing(expense) {
  editingExpenseId = expense.id;
  amountInput.value = formatMoney(expense.amount).replace(" ₸", "");
  categoryInput.value = expense.category;
  dateInput.value = expense.date;
  commentInput.value = expense.comment;
  formTitle.textContent = "Изменить трату";
  expenseSubmit.textContent = "Сохранить";
  cancelEditButton.hidden = false;
  clearAmountError();
  form.closest(".card").scrollIntoView({ block: "start" });
  amountInput.focus();
}

function leaveEditMode() {
  editingExpenseId = null;
  formTitle.textContent = "Новая трата";
  expenseSubmit.textContent = "Добавить";
  cancelEditButton.hidden = true;
  clearExpenseFields();
}

function clearExpenseFields() {
  amountInput.value = "";
  commentInput.value = "";
  clearAmountError();
  clearFieldError(dateInput, dateError);
  clearFieldError(commentInput, commentError);
  amountInput.focus();
}

function deleteExpense(expense) {
  const shouldDelete = window.confirm(
    `Удалить трату ${formatMoney(expense.amount)} в категории «${expense.category}»?`
  );

  if (!shouldDelete) {
    return;
  }

  expenses = expenses.filter((item) => item.id !== expense.id);
  saveExpenses();

  if (editingExpenseId === expense.id) {
    leaveEditMode();
  }

  render();
}

function getCurrentMonthTotals() {
  const now = new Date();
  return getMonthTotals(now.getFullYear(), now.getMonth());
}

function getMonthTotals(year, monthIndex) {
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}-`;
  const byCategory = Object.fromEntries(CATEGORY_NAMES.map((category) => [category, 0]));

  expenses.forEach((expense) => {
    if (expense.date.startsWith(monthPrefix)) {
      byCategory[expense.category] += expense.amount;
    }
  });

  return {
    byCategory,
    total: CATEGORY_NAMES.reduce((sum, category) => sum + byCategory[category], 0),
  };
}

function showAmountError(message) {
  amountError.textContent = message;
  amountInput.setAttribute("aria-invalid", "true");
}

function clearAmountError() {
  amountError.textContent = "";
  amountInput.removeAttribute("aria-invalid");
}

function showFieldError(input, error, message) {
  error.textContent = message;
  input.setAttribute("aria-invalid", "true");
}

function clearFieldError(input, error) {
  error.textContent = "";
  input.removeAttribute("aria-invalid");
}
