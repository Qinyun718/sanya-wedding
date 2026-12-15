// ---------------------------------------------------------------------------
// 状态持久化：localStorage 读写、数据清洗、备份导入导出
// ---------------------------------------------------------------------------
window.AppStore = (function () {
  const DATA = window.WEDDING_DATA; // 静态板块骨架
  const GUESTS = window.GUEST_DATA; // 宾客通用配置
  const STORAGE_KEY = "sanya_wedding_workbench_v5"; // 本地存储键名
  const VALID_SECTIONS = new Set(DATA.sections.map((s) => s.id)); // 有效板块 ID
  const VALID_EXPENSE_CATS = new Set([
    ...DATA.sections.map((s) => s.id),
    ...(DATA.extraExpenseCats || []).map((c) => c.id)
  ]); // 有效记账分类 ID

  // 生成空白默认状态（不包含任何私人默认数据）
  function createDefaultState() {
    const budget = {}; // 各板块规划预算（万元）
    DATA.sections.forEach((sec) => {
      budget[sec.id] = sec.budget;
    });
    return {
      activeTab: "home",
      budgetRev: 4,
      budgetCap: 0, // 总预算（万元）
      budget,
      todos: [],
      seenTodoIds: [],
      expenses: [],
      seenExpenseIds: [],
      expenseFilter: "all",
      guests: [],
      guestScope: "likely",
      guestFilterGroup: "all",
      guestFilterStatus: "all",
      westinPricing: { ...GUESTS.westinPricing },
      plan: {
        venueName: "", // 已定场地名称
        venueStatus: "", // 场地状态（如：已签合同）
        venueNote: "", // 场地日期、金额、权益等要点
        plannerName: "", // 已定策划名称
        plannerStatus: "", // 策划状态
        plannerNote: "" // 策划方案要点
      }
    };
  }

  // 清洗已保存的状态（完整保留用户云端或本地已有的所有预算、待办、记账与宾客）
  function normalize(saved, def) {
    const mergedBudget = {}; // 合并后的 4 个板块预算
    DATA.sections.forEach((sec) => {
      const val = saved.budget && saved.budget[sec.id] !== undefined ? Number(saved.budget[sec.id]) : sec.budget;
      mergedBudget[sec.id] = Number.isFinite(val) ? val : sec.budget;
    });

    const cleanedTodos = (Array.isArray(saved.todos) ? saved.todos : []).map((t) =>
      VALID_SECTIONS.has(t.section) ? t : { ...t, section: "travel" }
    );
    const cleanedExpenses = (Array.isArray(saved.expenses) ? saved.expenses : []).map((e) =>
      VALID_EXPENSE_CATS.has(e.cat) ? e : { ...e, cat: "other" }
    );
    const guests = Array.isArray(saved.guests) ? saved.guests : [];

    return {
      ...def,
      ...saved,
      budgetRev: 4,
      budget: mergedBudget,
      expenseFilter: saved.expenseFilter === "all" || VALID_EXPENSE_CATS.has(saved.expenseFilter) ? saved.expenseFilter || "all" : "all",
      todos: cleanedTodos,
      seenTodoIds: Array.isArray(saved.seenTodoIds) ? saved.seenTodoIds : [],
      expenses: cleanedExpenses,
      seenExpenseIds: Array.isArray(saved.seenExpenseIds) ? saved.seenExpenseIds : [],
      guests,
      guestFilterGroup: saved.guestFilterGroup || "all",
      westinPricing: { ...def.westinPricing, ...(saved.westinPricing || {}) },
      plan: { ...def.plan, ...(saved.plan || {}) }
    };
  }

  // 将任意保存的数据规范化为当前版本状态
  function fromSaved(saved) {
    const def = createDefaultState();
    return normalize(saved || {}, def);
  }

  // 从 localStorage 读取状态
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? fromSaved(JSON.parse(raw)) : createDefaultState();
    } catch {
      return createDefaultState();
    }
  }

  // 写入 localStorage，并在非静默保存时触发本地文件与云端 Gist 同步
  function saveState(state, skipFileSync) {
    if (!skipFileSync) state._updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    if (!skipFileSync && window.AppFileSync) window.AppFileSync.scheduleSave(state);
    if (!skipFileSync && window.AppCloudSync) window.AppCloudSync.schedulePush(state);
  }

  // HTML 属性值转义
  function escAttr(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // 右下角轻量提示
  let toastTimer = null; // 提示消失计时器
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // 导出全部数据为 JSON 备份
  function exportBackup(state) {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `备婚备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出备份");
  }

  return { createDefaultState, fromSaved, loadState, saveState, escAttr, showToast, exportBackup };
})();
