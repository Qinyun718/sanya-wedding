// ---------------------------------------------------------------------------
// 已定方案视图：从用户云端 state.plan 读写（公开仓库不留任何私人方案信息）
// ---------------------------------------------------------------------------
window.AppVenueView = (function () {
  const { saveState, escAttr } = window.AppStore; // 持久化与转义

  // 渲染单个可编辑方案卡片（场地 / 策划）
  function renderPlanCard(elId, state, keys, placeholders) {
    const el = document.getElementById(elId);
    if (!el) return;
    const plan = state.plan || (state.plan = {}); // 存储在云端的方案数据
    const [nameKey, statusKey, noteKey] = keys; // 字段名三元组
    el.innerHTML = `
      <div class="plan-edit-head">
        <input type="text" data-k="${nameKey}" value="${escAttr(plan[nameKey] || "")}" placeholder="${placeholders[0]}" />
        <input type="text" class="plan-status-inp" data-k="${statusKey}" value="${escAttr(plan[statusKey] || "")}" placeholder="${placeholders[1]}" />
      </div>
      <textarea class="plan-note-inp" rows="4" data-k="${noteKey}" placeholder="${placeholders[2]}">${escAttr(plan[noteKey] || "")}</textarea>
    `;
    el.querySelectorAll("[data-k]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        plan[e.target.dataset.k] = e.target.value;
        saveState(state);
      });
    });
  }

  // 已定方案页全量渲染
  function renderVenuePage(state) {
    renderPlanCard("confirmedVenue", state, ["venueName", "venueStatus", "venueNote"], [
      "已定场地名称（连接云同步后填写）",
      "状态（如：已签合同）",
      "记录婚礼日期、合同金额、房晚与餐饮、付款节点、权益等…"
    ]);
    renderPlanCard("confirmedPlanner", state, ["plannerName", "plannerStatus", "plannerNote"], [
      "已定策划团队（定稿后填写）",
      "状态（如：待定稿 / 已定稿）",
      "记录策划报价、场布方案、四大金刚、对接人等…"
    ]);
  }

  return { renderVenuePage };
})();
