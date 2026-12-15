// ---------------------------------------------------------------------------
// 宾客名单与房餐核算视图：按状态实时统计房晚、晚宴与外食费用
// ---------------------------------------------------------------------------
window.AppGuestView = (function () {
  const GD = window.GUEST_DATA; // 宾客分组、状态与默认口径
  const { saveState, escAttr, showToast } = window.AppStore; // 持久化与提示

  // 金额格式化（元）
  const yuan = (n) => `¥${Math.round(n).toLocaleString()}`;
  // 状态值 → 徽章等级
  const statusLevel = (val) => (GD.statuses.find((s) => s.value === val) || GD.statuses[2]).level;

  // 动态提取分组列表：有云端数据时按真实分组展示，无数据时显示通用分组
  function groupsOf(state) {
    const seen = []; // 去重后的分组列表
    (state.guests || []).forEach((g) => {
      if (g.group && !seen.includes(g.group)) seen.push(g.group);
    });
    return seen.length ? seen : GD.groups;
  }

  // 按当前统计口径过滤出参与算账的宾客行
  function scopedGuests(state) {
    const scope = state.guestScope || "likely"; // 统计口径
    return state.guests.filter((g) => {
      if (g.status === "不来了") return false;
      if (scope === "confirmed") return g.status === "已确认";
      if (scope === "likely") return g.status === "已确认" || g.status === "待确认";
      return true;
    });
  }

  // 根据宾客名单与单价参数，计算人数、房晚、酒店实付与外食费用
  function calcSummary(state) {
    const list = scopedGuests(state); // 纳入统计的宾客列表
    const p = state.westinPricing; // 房餐单价参数
    let adults = 0; // 成人数
    let kids = 0; // 小孩数
    let stdRooms = 0; // 普通房间数
    let stdNights = 0; // 普通房总房晚数
    let villas = 0; // 别墅套数
    let zeroRoomRows = 0; // 已纳入统计但房间数仍为 0 的条数（用于防漏提醒）

    list.forEach((g) => {
      const a = Math.max(0, Number(g.adults) || 0);
      const k = Math.max(0, Number(g.kids) || 0);
      const isSharing = Boolean(g.shareWith && state.guests.some((x) => x.id === g.shareWith && x.status !== "不来了")); // 是否有效拼房（由主房人计房）
      const r = isSharing ? 0 : Math.max(0, Number(g.rooms) || 0);
      const n = Math.max(0, Number(g.nights) || 0);
      adults += a;
      kids += k;
      if (a > 0 && r === 0 && !isSharing) zeroRoomRows += 1;
      if (g.roomType === "别墅") villas += r;
      else {
        stdRooms += r;
        stdNights += r * n;
      }
    });

    const dinnerPax = adults + (p.addCoupleDinner ? 2 : 0); // 晚宴成人席位
    const contractExtraNights = Number(p.contractExtraNights) || 0; // 合同已锁额外增订房晚（默认 6 晚）
    const contractExtraCost = contractExtraNights * (Number(p.contractExtraRate) || 950); // 合同增订房费（¥5,700）
    const contractTotal = (Number(p.packagePrice) || 0) + contractExtraCost; // 合同已锁总额（¥79,699，不可减房）
    const lockedRoomNights = (Number(p.includedRoomNights) || 0) + contractExtraNights; // 合同总锁普通房晚（28 + 6 = 34）
    const pendingRoomNights = Math.max(0, stdNights - lockedRoomNights); // 超出合同后续待追加房晚
    const unusedLockedNights = Math.max(0, lockedRoomNights - stdNights); // 若名单缩减，合同内未用完的房晚（不可退）
    const pendingRoomCost = pendingRoomNights * (Number(p.extraRoomRate) || 0); // 待追加房晚预估费（元）
    const extraDinnerPax = Math.max(0, dinnerPax - (Number(p.includedDinnerPax) || 0)); // 晚宴超额人数
    const extraDinnerCost = extraDinnerPax * (Number(p.extraDinnerRate) || 0); // 晚宴加人费（元）
    const pendingTotal = pendingRoomCost + extraDinnerCost; // 合同外后续预计追加（离店前结清）
    const hotelTotal = contractTotal + pendingTotal; // 酒店最终预计总价（元）

    const perTable = Math.max(1, Number(p.lunchPaxPerTable) || 10); // 每桌人数
    const lunchTables = dinnerPax > 0 ? Math.ceil(dinnerPax / perTable) : 0; // 出去吃需订桌数
    const mealCount = Math.max(0, Number(p.outsideMealCount) || 0); // 出去吃顿数
    const outsideCost = lunchTables * (Number(p.lunchTablePrice) || 0) * mealCount; // 外食餐饮费（元）
    const grandTotal = hotelTotal + outsideCost; // 酒店 + 外食合计（元）

    return {
      adults, kids, dinnerPax, stdRooms, stdNights, villas, zeroRoomRows,
      contractExtraNights, contractExtraCost, contractTotal, lockedRoomNights,
      pendingRoomNights, unusedLockedNights, pendingRoomCost,
      extraDinnerPax, extraDinnerCost, pendingTotal,
      hotelTotal, lunchTables, mealCount, outsideCost, grandTotal
    };
  }

  // 生成房间与合同锁定副标题（简短直观）
  function buildRoomSub(c) {
    const base = c.unusedLockedNights
      ? `共 ${c.stdNights} 晚 · 合同 ${c.lockedRoomNights}（余 ${c.unusedLockedNights}）`
      : `共 ${c.stdNights} 晚 · 合同 ${c.lockedRoomNights} · 待加 ${c.pendingRoomNights}`;
    return c.zeroRoomRows ? `${base} · ⚠️ ${c.zeroRoomRows} 条 0 房` : base;
  }

  // 渲染合同与待追加房餐核算面板
  function renderCalc(state) {
    const c = calcSummary(state); // 当前核算结果
    const p = state.westinPricing; // 房餐单价参数
    const cap = (Number(state.budgetCap) || 0) * 10000; // 整场总预算（元）
    const restForOthers = cap - c.grandTotal; // 扣掉酒店和外食后剩余预算（元）
    const roomSub = buildRoomSub(c); // 房晚对照说明
    const el = document.getElementById("westinCalc");

    el.innerHTML = `
      <div class="calc-head">
        <h3>${(state.plan && state.plan.venueName) || "场地与房餐核算"}</h3>
        <div class="calc-controls">
          <select id="guestScopeSel" aria-label="统计口径">
            <option value="likely" ${state.guestScope === "likely" ? "selected" : ""}>已确认 + 待确认</option>
            <option value="confirmed" ${state.guestScope === "confirmed" ? "selected" : ""}>仅已确认</option>
            <option value="all" ${state.guestScope === "all" ? "selected" : ""}>全部</option>
          </select>
          <label class="inline-check">
            <input type="checkbox" id="addCoupleChk" ${p.addCoupleDinner ? "checked" : ""} />
            另计新人 2 位
          </label>
        </div>
      </div>

      <div class="calc-kpis">
        <div class="calc-box">
          <span>人数</span>
          <strong id="ckPax">${c.adults} 成人${c.kids ? ` · ${c.kids} 小孩` : ""}</strong>
          <small id="ckPaxSub">晚宴 ${c.dinnerPax} 人（超 ${c.extraDinnerPax}）</small>
        </div>
        <div class="calc-box">
          <span>房间</span>
          <strong id="ckRooms">${c.stdRooms} 间${c.villas ? ` + ${c.villas} 别墅` : ""}</strong>
          <small id="ckRoomsSub">${roomSub}</small>
        </div>
        <div class="calc-box">
          <span>酒店预计</span>
          <strong id="ckHotel">${yuan(c.hotelTotal)}</strong>
          <small id="ckHotelSub">合同 ${yuan(c.contractTotal)} + 待加 ${yuan(c.pendingTotal)}</small>
        </div>
        <div class="calc-box calc-accent">
          <span>酒店 + 午餐</span>
          <strong id="ckGrand">${yuan(c.grandTotal)}</strong>
          <small id="ckGrandSub">午餐 ${c.lunchTables} 桌 × ${c.mealCount} 顿 ${yuan(c.outsideCost)}</small>
        </div>
      </div>

      <div class="calc-params">
        <label>合同增订(晚)<input type="number" min="0" step="1" data-pk="contractExtraNights" value="${p.contractExtraNights}" /></label>
        <label>加房单价(元)<input type="number" min="0" step="50" data-pk="extraRoomRate" value="${p.extraRoomRate}" /></label>
        <label>晚宴加人(元)<input type="number" min="0" step="10" data-pk="extraDinnerRate" value="${p.extraDinnerRate}" /></label>
        <label>午餐每桌(元)<input type="number" min="0" step="10" data-pk="lunchTablePrice" value="${p.lunchTablePrice}" /></label>
        <label>午餐顿数<input type="number" min="0" max="6" step="1" data-pk="outsideMealCount" value="${p.outsideMealCount}" /></label>
        <label>套餐价(元)<input type="number" min="0" step="100" data-pk="packagePrice" value="${p.packagePrice}" /></label>
      </div>

      <div class="calc-foot">
        <span class="sub" id="ckFoot">扣掉酒店与午餐，总预算余 <b>${yuan(restForOthers)}</b></span>
        <button class="btn btn-ghost btn-sm" id="btnSyncHotelBudget" type="button">同步 ${((Math.ceil(c.grandTotal / 1000) * 1000) / 10000).toFixed(1)} 万到酒店预算</button>
      </div>
    `;

    // 仅刷新核算数字（输入单价时不重建 DOM，避免打断光标）
    function syncCalcText() {
      const n = calcSummary(state); // 最新核算结果
      const rest = (Number(state.budgetCap) || 0) * 10000 - n.grandTotal; // 剩余预算
      el.querySelector("#ckPax").textContent = `${n.adults} 成人${n.kids ? ` · ${n.kids} 小孩` : ""}`;
      el.querySelector("#ckPaxSub").textContent = `晚宴 ${n.dinnerPax} 人（超 ${n.extraDinnerPax}）`;
      el.querySelector("#ckRooms").textContent = `${n.stdRooms} 间${n.villas ? ` + ${n.villas} 别墅` : ""}`;
      el.querySelector("#ckRoomsSub").textContent = buildRoomSub(n);
      el.querySelector("#ckHotel").textContent = yuan(n.hotelTotal);
      el.querySelector("#ckHotelSub").textContent = `合同 ${yuan(n.contractTotal)} + 待加 ${yuan(n.pendingTotal)}`;
      el.querySelector("#ckGrand").textContent = yuan(n.grandTotal);
      el.querySelector("#ckGrandSub").textContent = `午餐 ${n.lunchTables} 桌 × ${n.mealCount} 顿 ${yuan(n.outsideCost)}`;
      el.querySelector("#ckFoot").innerHTML = `扣掉酒店与午餐，总预算余 <b>${yuan(rest)}</b>`;
      el.querySelector("#btnSyncHotelBudget").textContent = `同步 ${((Math.ceil(n.grandTotal / 1000) * 1000) / 10000).toFixed(1)} 万到酒店预算`;
    }

    el.querySelector("#guestScopeSel").addEventListener("change", (e) => {
      state.guestScope = e.target.value;
      saveState(state);
      renderCalc(state);
      renderGroupBar(state);
    });
    el.querySelector("#addCoupleChk").addEventListener("change", (e) => {
      p.addCoupleDinner = e.target.checked;
      saveState(state);
      renderCalc(state);
    });
    el.querySelectorAll("[data-pk]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        if (e.target.value === "") return;
        const key = e.target.dataset.pk; // 被修改的价格字段
        p[key] = Math.max(0, Number(e.target.value) || 0);
        saveState(state);
        syncCalcText();
      });
      inp.addEventListener("change", (e) => {
        const key = e.target.dataset.pk; // 失焦时补齐空值并完整刷新
        p[key] = Math.max(0, Number(e.target.value) || 0);
        saveState(state);
        renderCalc(state);
      });
    });
    el.querySelector("#btnSyncHotelBudget").addEventListener("click", () => {
      const latest = calcSummary(state); // 点击瞬间最新合计
      const wan = Math.ceil(latest.grandTotal / 1000) / 10; // 向上取整到 0.1 万
      state.budget.hotelPkg = wan;
      saveState(state);
      window.AppHomeView.refresh(state);
      showToast(`首页「酒店与场地」规划已更新为 ${wan} 万`);
    });
  }

  // 按分组展示人数与房间小计（点卡片快速筛选该组）
  function renderGroupBar(state) {
    const bar = document.getElementById("guestGroupBar");
    const active = scopedGuests(state); // 当前口径纳入统计的宾客
    const cards = groupsOf(state).map((grp) => {
      const rows = active.filter((g) => g.group === grp); // 本组纳入统计的行
      const adults = rows.reduce((s, g) => s + (Number(g.adults) || 0), 0); // 本组成人数
      const kids = rows.reduce((s, g) => s + (Number(g.kids) || 0), 0); // 本组小孩数
      const rooms = rows.filter((g) => g.roomType !== "别墅" && !g.shareWith).reduce((s, g) => s + (Number(g.rooms) || 0), 0); // 普通房间数（不含拼房从属行）
      const villa = rows.filter((g) => g.roomType === "别墅").reduce((s, g) => s + (Number(g.rooms) || 0), 0); // 别墅套数
      const totalRows = state.guests.filter((g) => g.group === grp).length; // 本组总条数
      const isCur = state.guestFilterGroup === grp;
      return `
        <button type="button" class="group-chip ${isCur ? "active" : ""}" data-grp="${escAttr(grp)}">
          <strong>${grp}</strong>
          <span>${rooms} 间${villa ? ` + ${villa} 别墅` : ""} · ${adults} 人${kids ? ` + ${kids} 娃` : ""}</span>
        </button>
      `;
    });
    bar.innerHTML = cards.join("");
    bar.querySelectorAll("[data-grp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const grp = btn.dataset.grp; // 被点击的组别
        state.guestFilterGroup = state.guestFilterGroup === grp ? "all" : grp;
        document.getElementById("guestFilterGroup").value = state.guestFilterGroup;
        saveState(state);
        renderGroupBar(state);
        renderTable(state);
      });
    });
  }

  // 初始化新增表单与筛选下拉选项
  function initControls(state) {
    const addGrp = document.getElementById("gGroup"); // 新增表单组别下拉
    const addSt = document.getElementById("gStatus"); // 新增表单状态下拉
    const fGrp = document.getElementById("guestFilterGroup"); // 组别筛选下拉
    const fSt = document.getElementById("guestFilterStatus"); // 状态筛选下拉

    const groups = groupsOf(state); // 当前有效分组列表
    addGrp.innerHTML = "";
    fGrp.innerHTML = `<option value="all">全部分组</option>`;
    groups.forEach((grp) => {
      addGrp.add(new Option(grp, grp));
      fGrp.add(new Option(grp, grp));
    });
    if (!addSt.options.length) {
      GD.statuses.forEach((st) => {
        addSt.add(new Option(st.label, st.value));
        fSt.add(new Option(st.label, st.value));
      });
    }
    fGrp.value = groups.includes(state.guestFilterGroup) ? state.guestFilterGroup : "all";
    fSt.value = state.guestFilterStatus || "all";
  }

  // 渲染可编辑的宾客名单表
  function renderTable(state) {
    const body = document.getElementById("guestBody");
    const rows = state.guests.filter(
      (g) =>
        (state.guestFilterGroup === "all" || g.group === state.guestFilterGroup) &&
        (state.guestFilterStatus === "all" || g.status === state.guestFilterStatus)
    );
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="12" class="empty">当前筛选条件下没有宾客</td></tr>`;
      return;
    }

    // 建立 id → 宾客 与 主房人 id → 拼房室友列表 的映射，双向展示拼房关系
    const byId = Object.fromEntries(state.guests.map((x) => [x.id, x])); // 全部宾客索引
    const roommatesOf = {}; // 主房人 id → 拼进来的室友数组
    state.guests.forEach((x) => {
      if (x.shareWith && x.status !== "不来了" && byId[x.shareWith]) {
        (roommatesOf[x.shareWith] = roommatesOf[x.shareWith] || []).push(x);
      }
    });
    // 可选为拼房主房人的候选（排除“不来了”和自己也是拼别人的行，防止循环拼房）
    const hostCandidates = state.guests.filter((x) => x.status !== "不来了" && !x.shareWith);

    body.innerHTML = "";
    rows.forEach((g) => {
      const tr = document.createElement("tr");
      const lv = statusLevel(g.status); // 状态样式级别
      if (g.status === "不来了") tr.className = "guest-off";

      const host = g.shareWith ? byId[g.shareWith] : null; // 拼房主房人对象
      const mates = roommatesOf[g.id] || []; // 拼到当前行名下的室友们
      const isSharing = Boolean(host && host.status !== "不来了"); // 当前行是否为有效拼房从属行
      const roomNights = isSharing
        ? `<span class="share-tag">🤝 拼 ${escAttr(host.name)}</span>`
        : g.roomType === "别墅"
          ? "含套内"
          : `${(Number(g.rooms) || 0) * (Number(g.nights) || 0)} 晚${mates.length ? `<span class="share-tag">🤝 +${mates.map((m) => escAttr(m.name)).join("、")}</span>` : ""}`;
      const needRoomWarn = !isSharing && (g.status === "已确认" || g.status === "待确认") && (Number(g.adults) || 0) > 0 && (Number(g.rooms) || 0) === 0; // 已确认/待确认但房间数为 0 时高亮提示

      // 拼房下拉选项：若别人已经拼到自己名下，直接显示同住室友，避免循环；否则列出可选主房人（同组优先）
      const shareCellHtml = mates.length
        ? `<span class="share-host" title="室友已关联到此房间">主房 · +${mates.map((m) => escAttr(m.name)).join("、")}</span>`
        : `<select data-f="shareWith" class="share-sel ${isSharing ? "active" : ""}">
            <option value="">不拼房</option>
            ${hostCandidates
              .filter((x) => x.id !== g.id)
              .sort((a, b) => Number(b.group === g.group) - Number(a.group === g.group))
              .map((x) => `<option value="${escAttr(x.id)}" ${x.id === g.shareWith ? "selected" : ""}>拼 ${escAttr(x.name)}（${x.group}）</option>`)
              .join("")}
          </select>`;

      tr.innerHTML = `
        <td><select data-f="group">${groupsOf(state).map((grp) => `<option ${grp === g.group ? "selected" : ""}>${grp}</option>`).join("")}</select></td>
        <td><input type="text" value="${escAttr(g.name)}" data-f="name" /></td>
        <td><select data-f="status" class="status-sel st-${lv}">${GD.statuses.map((st) => `<option value="${st.value}" ${st.value === g.status ? "selected" : ""}>${st.label}</option>`).join("")}</select></td>
        <td><input type="number" min="0" max="20" step="1" value="${Number(g.adults) || 0}" data-f="adults" class="num-inp" /></td>
        <td><input type="number" min="0" max="10" step="1" value="${Number(g.kids) || 0}" data-f="kids" class="num-inp" /></td>
        <td><input type="number" min="0" max="10" step="1" value="${isSharing ? 0 : Number(g.rooms) || 0}" data-f="rooms" class="num-inp ${needRoomWarn ? "room-warn" : ""}" ${isSharing ? "disabled" : ""} title="${isSharing ? `已与 ${escAttr(host.name)} 拼房，房间计在对方名下` : needRoomWarn ? "已确认/待确认但房间数为 0，如不拼房请改为 1" : "房间数"}" /></td>
        <td><select data-f="roomType" ${isSharing ? "disabled" : ""}>${(GD.roomTypes || ["普通房", "别墅"]).map((rt) => `<option ${rt === g.roomType ? "selected" : ""}>${rt}</option>`).join("")}</select></td>
        <td>${shareCellHtml}</td>
        <td><input type="number" min="0" max="5" step="1" value="${Number(g.nights) || 0}" data-f="nights" class="num-inp" ${isSharing ? "disabled" : ""} /></td>
        <td class="sub-cell">${roomNights}</td>
        <td><input type="text" value="${escAttr(g.note)}" data-f="note" placeholder="航班、忌口…" /></td>
        <td><button class="icon-btn always" type="button" title="删除">×</button></td>
      `;

      tr.querySelectorAll("[data-f]").forEach((ctrl) => {
        const f = ctrl.dataset.f; // 当前控件对应的字段
        const isNum = ["adults", "kids", "rooms", "nights"].includes(f); // 是否数字字段
        const isSelect = ctrl.tagName === "SELECT"; // 是否下拉选择框

        // 输入框边敲边实时更新上方核算卡片与房晚（不重绘表格，绝不丢光标）
        if (!isSelect) {
          ctrl.addEventListener("input", (e) => {
            if (isNum && e.target.value === "") return;
            g[f] = isNum ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
            saveState(state);
            if (isNum) {
              tr.querySelector(".sub-cell").textContent = g.roomType === "别墅" ? "含套内" : `${(Number(g.rooms) || 0) * (Number(g.nights) || 0)} 晚`;
              renderCalc(state);
              renderGroupBar(state);
            }
          });
        }

        ctrl.addEventListener("change", (e) => {
          g[f] = isNum ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
          if (f === "shareWith") {
            if (g.shareWith) {
              const target = byId[g.shareWith]; // 目标主房人
              g.rooms = 0; // 拼房由主房人计房，避免重复算房晚
              if (target && (Number(target.rooms) || 0) === 0) target.rooms = 1; // 确保主房人至少占 1 间
              showToast(`已关联：${g.name} 与 ${target ? target.name : "对方"} 拼房`);
            } else if ((g.status === "已确认" || g.status === "待确认") && (Number(g.rooms) || 0) === 0) {
              g.rooms = 1; // 取消拼房时自动恢复 1 间
              showToast(`已取消拼房，为 ${g.name} 恢复 1 间房`);
            }
          }
          // 主房人改成「不来了」时，自动解除关联到他名下的拼房
          if (f === "status" && g.status === "不来了") {
            state.guests.forEach((m) => {
              if (m.shareWith === g.id) {
                m.shareWith = "";
                if (m.status === "已确认" || m.status === "待确认") m.rooms = 1;
              }
            });
          }
          // 从未确认/不来了改成已确认或待确认时，若未拼房且房间数为 0 则自动配房
          if (f === "status" && !g.shareWith && (g.status === "已确认" || g.status === "待确认") && (Number(g.rooms) || 0) === 0 && (Number(g.adults) || 0) > 0) {
            g.rooms = Math.max(1, Math.ceil(Number(g.adults) / 2));
            showToast(`已自动为 ${g.name} 配 ${g.rooms} 间房（如拼房可在「拼房」列关联）`);
          }
          saveState(state);
          renderCalc(state);
          renderGroupBar(state);
          if (isSelect || isNum) renderTable(state);
        });
      });

      tr.querySelector("button").addEventListener("click", () => {
        // 删除主房人时同步解除拼房引用
        state.guests.forEach((m) => {
          if (m.shareWith === g.id) m.shareWith = "";
        });
        state.guests = state.guests.filter((item) => item !== g);
        saveState(state);
        renderCalc(state);
        renderGroupBar(state);
        renderTable(state);
        showToast("已移出这位宾客");
      });

      body.appendChild(tr);
    });
  }

  // 导出宾客名单 CSV（含拼房对象姓名，可直接作酒店分房表）
  function exportCsv(state) {
    const byId = Object.fromEntries(state.guests.map((x) => [x.id, x])); // 宾客索引
    const header = ["分组", "姓名", "状态", "成人数", "小孩数", "房间数", "房型", "拼房对象", "住几晚", "普通房晚", "备注"]; // 表头
    const lines = [header.join(",")].concat(
      state.guests.map((g) => {
        const hostName = g.shareWith && byId[g.shareWith] ? `与 ${byId[g.shareWith].name} 同住` : ""; // 拼房说明
        const rn = g.shareWith || g.roomType === "别墅" ? 0 : (Number(g.rooms) || 0) * (Number(g.nights) || 0); // 折算普通房晚
        return [g.group, g.name, g.status, g.adults, g.kids, g.shareWith ? 0 : g.rooms, g.roomType, hostName, g.nights, rn, g.note]
          .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
          .join(",");
      })
    );
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `婚礼宾客名单_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出宾客 CSV");
  }

  // 宾客页全量渲染
  function renderGuestPage(state) {
    initControls(state);
    renderCalc(state);
    renderGroupBar(state);
    renderTable(state);
  }

  return { renderGuestPage, renderCalc, renderGroupBar, renderTable, exportCsv, calcSummary };
})();
