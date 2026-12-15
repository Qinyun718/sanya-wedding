// ---------------------------------------------------------------------------
// 首页视图：预算总览、6 个板块（预算 + 待办）、记账流水、调研参考价
// ---------------------------------------------------------------------------
window.AppHomeView = (function () {
  const DATA = window.WEDDING_DATA; // 静态数据
  const { saveState, escAttr, showToast } = window.AppStore; // 持久化与提示
  const STATUSES = ["已付全款", "已付定金", "待付款", "待付尾款"]; // 付款状态选项
  const EXPENSE_CATS = DATA.sections.concat(DATA.extraExpenseCats || []); // 记账可选分类（4 板块 + 其他）

  // 金额格式化（元）
  const yuan = (n) => `¥${Math.round(n).toLocaleString()}`;

  // 各板块已记账金额（元）
  function spentBySection(state) {
    const map = Object.fromEntries(DATA.sections.map((s) => [s.id, 0]));
    state.expenses.forEach((e) => {
      if (map[e.cat] !== undefined) map[e.cat] += Number(e.amount) || 0;
    });
    return map;
  }

  // 顶部总览：规划合计（含未分配机动余量）、已记账、剩余、待办完成度
  function renderKpis(state) {
    const cap = (Number(state.budgetCap) || 0) * 10000; // 总预算（元）
    const planned = DATA.sections.reduce((s, sec) => s + (Number(state.budget[sec.id]) || 0) * 10000, 0); // 规划合计（元）
    const spent = state.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0); // 已记账（含「其他」分类，元）
    const paid = state.expenses
      .filter((e) => e.status === "已付全款" || e.status === "已付定金")
      .reduce((s, e) => s + (Number(e.amount) || 0), 0); // 实际已付（元）
    const done = state.todos.filter((t) => t.done).length; // 已完成待办数

    const plannedEl = document.getElementById("kpiPlanned");
    plannedEl.textContent = yuan(planned);
    plannedEl.className = planned > cap ? "over" : "";
    const bufferEl = document.getElementById("kpiBuffer");
    if (bufferEl) bufferEl.textContent = cap >= planned ? `未分配 ${yuan(cap - planned)}` : `超 ${yuan(planned - cap)}`;
    document.getElementById("kpiSpent").textContent = yuan(spent);
    document.getElementById("kpiPaid").textContent = `已付 ${yuan(paid)}`;
    const remainEl = document.getElementById("kpiRemain");
    remainEl.textContent = cap >= spent ? yuan(cap - spent) : `-${yuan(spent - cap)}`;
    remainEl.className = cap < spent ? "over" : "";
    document.getElementById("kpiTodos").textContent = `${done} / ${state.todos.length}`;
  }

  // 把待办文字换成输入框，回车或失焦保存
  function startEdit(li, todo, state) {
    const span = li.querySelector(".todo-text");
    const inp = document.createElement("input");
    inp.type = "text";
    inp.className = "todo-edit";
    inp.value = todo.text;
    span.replaceWith(inp);
    inp.focus();
    inp.addEventListener("blur", () => {
      const text = inp.value.trim(); // 修改后的文字
      if (text) todo.text = text;
      saveState(state);
      refresh(state);
    });
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") inp.blur();
      if (e.key === "Escape") refresh(state);
    });
  }

  // 单条待办
  function todoItem(todo, state) {
    const li = document.createElement("li");
    li.className = `todo ${todo.done ? "done" : ""}`;
    li.innerHTML = `<input type="checkbox" ${todo.done ? "checked" : ""} /><span class="todo-text" title="点击修改">${escAttr(todo.text)}</span><button class="icon-btn" type="button" title="删除">×</button>`;
    li.querySelector("input").addEventListener("change", (e) => {
      todo.done = e.target.checked;
      saveState(state);
      refresh(state);
    });
    li.querySelector(".todo-text").addEventListener("click", () => startEdit(li, todo, state));
    li.querySelector("button").addEventListener("click", () => {
      state.todos = state.todos.filter((t) => t !== todo);
      saveState(state);
      refresh(state);
    });
    return li;
  }

  // 4 个核心板块卡片：规划预算、花费进度、待办清单（简洁无多余备注）
  function renderSections(state) {
    const spent = spentBySection(state); // 各板块已记账
    const grid = document.getElementById("sectionGrid");
    grid.innerHTML = "";
    DATA.sections.forEach((sec) => {
      const plan = (Number(state.budget[sec.id]) || 0) * 10000; // 规划（元）
      const used = spent[sec.id]; // 已记（元）
      const pct = plan > 0 ? Math.min(100, Math.round((used / plan) * 100)) : 0; // 花费进度
      const card = document.createElement("div");
      card.className = "section-card";
      card.innerHTML = `
        <div class="sec-head">
          <h3><i style="background:${sec.color}"></i>${sec.name}</h3>
          <label class="sec-budget">规划<input type="number" min="0" step="0.1" value="${state.budget[sec.id]}" />万</label>
        </div>
        <div class="sec-bar ${used > plan ? "over" : ""}"><i style="width:${pct}%;background:${sec.color}"></i></div>
        <div class="sec-money"><span>已记 ${yuan(used)}</span><span>${used > plan ? `超 ${yuan(used - plan)}` : `余 ${yuan(plan - used)}`}</span></div>
        <ul class="todo-list"></ul>
        <form class="todo-add"><input type="text" placeholder="+ 添加待办" /></form>
      `;
      const budgetInput = card.querySelector(".sec-budget input"); // 规划金额输入框
      budgetInput.addEventListener("input", (e) => {
        if (e.target.value === "") return;
        state.budget[sec.id] = Math.max(0, Number(e.target.value) || 0);
        saveState(state);
        renderKpis(state);
      });
      budgetInput.addEventListener("change", () => renderSections(state));

      const ul = card.querySelector("ul");
      const secTodos = state.todos
        .filter((t) => t.section === sec.id)
        .sort((a, b) => Number(a.done) - Number(b.done)); // 未完成排前面，已完成沉底
      secTodos.forEach((t) => ul.appendChild(todoItem(t, state)));

      card.querySelector(".todo-add").addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = e.target.querySelector("input"); // 新待办输入框
        const text = inp.value.trim();
        if (!text) return;
        state.todos.push({ id: `t_${Date.now()}`, section: sec.id, text, done: false });
        saveState(state);
        refresh(state);
      });
      grid.appendChild(card);
    });
  }

  // 初始化记账表单的板块下拉、筛选下拉与默认日期
  function initExpenseForm(state) {
    const catSel = document.getElementById("expCat");
    const filterSel = document.getElementById("expenseFilter");
    if (!catSel.options.length) {
      EXPENSE_CATS.forEach((s) => {
        catSel.add(new Option(s.name, s.id));
        filterSel.add(new Option(s.name, s.id));
      });
    }
    filterSel.value = state.expenseFilter || "all";
    const dateInput = document.getElementById("expDate");
    if (!dateInput.value) dateInput.value = new Date().toISOString().slice(0, 10);
  }

  // 记账流水表（可直接改日期、板块、金额、状态、备注）
  function renderExpenses(state) {
    const body = document.getElementById("expenseBody");
    const rows = state.expenses.filter((e) => state.expenseFilter === "all" || e.cat === state.expenseFilter); // 当前筛选结果
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="7" class="empty">还没有记账，在上面记第一笔</td></tr>`;
      return;
    }
    body.innerHTML = "";
    rows.forEach((ex) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><input type="date" value="${escAttr(ex.date)}" data-f="date" /></td>
        <td><select data-f="cat">${EXPENSE_CATS.map((s) => `<option value="${s.id}" ${s.id === ex.cat ? "selected" : ""}>${s.name}</option>`).join("")}</select></td>
        <td><input type="text" value="${escAttr(ex.title)}" data-f="title" /></td>
        <td><input type="number" min="0" step="1" value="${Number(ex.amount) || 0}" data-f="amount" class="amount" /></td>
        <td><select data-f="status">${STATUSES.map((s) => `<option ${s === ex.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
        <td><input type="text" value="${escAttr(ex.note)}" data-f="note" /></td>
        <td><button class="icon-btn always" type="button" title="删除">×</button></td>
      `;
      tr.querySelectorAll("[data-f]").forEach((ctrl) => {
        ctrl.addEventListener("change", (e) => {
          const f = e.target.dataset.f; // 被修改的字段
          ex[f] = f === "amount" ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
          saveState(state);
          refresh(state);
        });
      });
      tr.querySelector("button").addEventListener("click", () => {
        state.expenses = state.expenses.filter((item) => item !== ex);
        saveState(state);
        refresh(state);
        renderExpenses(state);
        showToast("已删除这笔");
      });
      body.appendChild(tr);
    });
  }

  // 导出可用 Excel / Numbers 打开的 CSV
  function exportCsv(state) {
    const names = Object.fromEntries(EXPENSE_CATS.map((s) => [s.id, s.name])); // 分类名称
    const lines = [["日期", "板块", "项目", "金额(元)", "付款状态", "备注"].join(",")].concat(
      state.expenses.map((e) =>
        [e.date, names[e.cat] || e.cat, e.title, e.amount, e.status, e.note].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")
      )
    );
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `备婚记账_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出 CSV");
  }

  // 预算或待办变化后刷新总览和板块
  function refresh(state) {
    renderKpis(state);
    renderSections(state);
  }

  // 首页全量渲染
  function renderHome(state) {
    document.getElementById("budgetCapInput").value = state.budgetCap;
    initExpenseForm(state);
    refresh(state);
    renderExpenses(state);
  }

  return { renderHome, renderKpis, refresh, renderExpenses, exportCsv };
})();
