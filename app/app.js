// ---------------------------------------------------------------------------
// 主控制器：页签切换、总预算与住宿口径、记账表单、备份导入导出
// ---------------------------------------------------------------------------
(function () {
  const Store = window.AppStore; // 持久化
  const Home = window.AppHomeView; // 首页视图
  const Guest = window.AppGuestView; // 宾客与核算视图
  const Venue = window.AppVenueView; // 场地与策划视图
  const VALID_TABS = ["home", "guests", "venues"]; // 允许的页签
  let state = Store.loadState(); // 当前状态

  // 切换页签（切回首页时顺带刷新最新汇总）
  function switchTab(tab) {
    state.activeTab = VALID_TABS.includes(tab) ? tab : "home";
    Store.saveState(state, true);
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === state.activeTab));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${state.activeTab}`));
    if (state.activeTab === "home") Home.refresh(state);
    if (state.activeTab === "venues") Venue.renderVenuePage(state);
    if (state.activeTab === "guests") Guest.renderCalc(state);
    document.getElementById("brandSub").textContent = state.plan?.venueName || "";
  }

  // 渲染和切换页面不应产生新的写入时间或触发云端推送。
  function renderAll() {
    Home.renderHome(state);
    Guest.renderGuestPage(state);
    switchTab(state.activeTab);
  }

  // 绑定页面级事件（板块、待办、表格行内的事件在各自视图里绑定）
  function bindEvents() {
    document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

    document.getElementById("budgetCapInput").addEventListener("input", (e) => {
      if (e.target.value === "") return;
      state.budgetCap = Math.max(0, Number(e.target.value) || 0);
      Store.saveState(state);
      Home.renderKpis(state);
      Guest.renderCalc(state);
    });

    const resetBtn = document.getElementById("btnResetBudget");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        window.WEDDING_DATA.sections.forEach((s) => {
          state.budget[s.id] = s.budget;
        });
        Store.saveState(state);
        Home.refresh(state);
        Store.showToast("已重置规划");
      });
    }

    document.getElementById("expenseForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const title = document.getElementById("expTitle"); // 项目输入框
      const amount = document.getElementById("expAmount"); // 金额输入框
      const note = document.getElementById("expNote"); // 备注输入框
      if (!title.value.trim() || amount.value === "") return;
      state.expenses.unshift({
        id: `ex_${Date.now()}`,
        date: document.getElementById("expDate").value,
        cat: document.getElementById("expCat").value,
        title: title.value.trim(),
        amount: Math.max(0, Number(amount.value) || 0),
        status: document.getElementById("expStatus").value,
        note: note.value.trim()
      });
      title.value = "";
      amount.value = "";
      note.value = "";
      Store.saveState(state);
      Home.refresh(state);
      Home.renderExpenses(state);
      Store.showToast("记好了");
    });

    document.getElementById("expenseFilter").addEventListener("change", (e) => {
      state.expenseFilter = e.target.value;
      Store.saveState(state);
      Home.renderExpenses(state);
    });
    document.getElementById("btnCsv").addEventListener("click", () => Home.exportCsv(state));

    document.getElementById("guestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const nameEl = document.getElementById("gName"); // 姓名输入框
      const noteEl = document.getElementById("gNote"); // 备注输入框
      if (!nameEl.value.trim()) return;
      state.guests.push({
        id: `g_${Date.now()}`,
        group: document.getElementById("gGroup").value,
        name: nameEl.value.trim(),
        status: document.getElementById("gStatus").value,
        adults: Math.max(0, Number(document.getElementById("gAdults").value) || 0),
        kids: Math.max(0, Number(document.getElementById("gKids").value) || 0),
        rooms: Math.max(0, Number(document.getElementById("gRooms").value) || 0),
        roomType: document.getElementById("gRoomType").value,
        nights: Math.max(0, Number(document.getElementById("gNights").value) || 0),
        note: noteEl.value.trim()
      });
      nameEl.value = "";
      noteEl.value = "";
      Store.saveState(state);
      Guest.renderGuestPage(state);
      Store.showToast("已添加到名单");
    });

    document.getElementById("guestFilterGroup").addEventListener("change", (e) => {
      state.guestFilterGroup = e.target.value;
      Store.saveState(state);
      Guest.renderGroupBar(state);
      Guest.renderTable(state);
    });
    document.getElementById("guestFilterStatus").addEventListener("change", (e) => {
      state.guestFilterStatus = e.target.value;
      Store.saveState(state);
      Guest.renderTable(state);
    });
    document.getElementById("btnGuestCsv").addEventListener("click", () => Guest.exportCsv(state));

    document.getElementById("btnCloudSync").addEventListener("click", () => {
      if (window.AppCloudSync) window.AppCloudSync.openModal();
    });

    document.getElementById("btnAutoSave").addEventListener("click", () => {
      if (window.AppFileSync) {
        window.AppFileSync.bindOrSync(
          () => state,
          (remote) => {
            state = Store.fromSaved(remote);
            Store.saveState(state, true);
            renderAll();
          }
        );
      }
    });

    document.getElementById("btnExport").addEventListener("click", () => Store.exportBackup(state));
    document.getElementById("fileImport").addEventListener("change", (e) => {
      const file = e.target.files[0]; // 选中的备份文件
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state = Store.fromSaved(JSON.parse(reader.result));
          Store.saveState(state);
          renderAll();
          Store.showToast("备份已恢复");
        } catch {
          Store.showToast("文件格式不对，没能恢复");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
  }

  bindEvents();
  renderAll();
  // 初始化本地自动保存通道与 GitHub 私有 Gist 云同步
  const applyRemote = (remote) => {
    state = Store.fromSaved({ ...remote, activeTab: state.activeTab });
    renderAll();
  };
  if (window.AppFileSync) {
    window.AppFileSync.init(() => state, applyRemote);
  }
  if (window.AppCloudSync) {
    window.AppCloudSync.init(() => state, applyRemote);
  }
})();
