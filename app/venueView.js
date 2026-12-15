// ---------------------------------------------------------------------------
// 已定方案视图：仅对已接入云同步的设备/本地展示已定场地与参考布置；陌生人访问保持空白
// ---------------------------------------------------------------------------
window.AppVenueView = (function () {
  const { saveState, escAttr } = window.AppStore; // 持久化与转义

  // 已签约场地的初始预填（仅在已接入云同步且尚未填写时自动写入私有云）
  const DEFAULT_PLAN = {
    venueName: "三亚海棠湾民生威斯汀度假酒店 · 汀海草坪",
    venueStatus: "已签合同",
    venueNote: [
      "婚礼日期：2027-10-30（周六）· 入住 10/29–10/31 两晚",
      "合同总额：¥79,699（30 人套餐 ¥73,999 + 增订 6 房晚 ¥5,700）",
      "房晚与餐饮：34 间夜豪华双床 + 1 两居别墅×2 晚 · 30 人自助晚宴 · 均含双早",
      "付款节点：2026/12/18 ¥39,849 · 2027/08/30 ¥23,910 · 2027/09/30 ¥15,940",
      "权益与调房：45 分乐队 · 6 次商务车接送 · 免费雨备 · 2027/09/30 前可微调房型",
      "酒店对接：张舒豪（海棠湾威斯汀）"
    ].join("\n"),
    plannerName: "待定稿",
    plannerStatus: "对接中：尚诚 / 岛旅纪",
    plannerNote: ""
  };

  // 参考布置缩略图列表（公开网络参考图，仅对已连接云同步或本地打开时显示）
  const REF_IMAGES = [
    { src: "参考布置/椰林野花茶壶装置.jpg", caption: "茶壶装置 + 野花草甸" },
    { src: "参考布置/海口婚礼-独家记忆/01.jpg", caption: "主装置：邮轮 + 名字" },
    { src: "参考布置/海口婚礼-独家记忆/03.jpg", caption: "合影台：格纹蛋糕" },
    { src: "参考布置/海口婚礼-独家记忆/06.jpg", caption: "日期牌：花簇 + 星星" },
    { src: "参考布置/海口婚礼-独家记忆/14.jpg", caption: "整体：透明伞宾客区" },
    { src: "参考布置/海口婚礼-独家记忆/15.jpg", caption: "晚宴：蓝色纱幔舞台" },
    { src: "参考布置/海口婚礼-独家记忆/16.jpg", caption: "细节：手绘背板 + 蛋糕" }
  ];

  // 判断当前是否已授权（本地打开或已接入私有云同步）
  function isAuthorized() {
    const isLocal = location.protocol === "file:" || location.hostname === "127.0.0.1" || location.hostname === "localhost";
    return isLocal || Boolean(window.AppCloudSync && window.AppCloudSync.isConnected());
  }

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
      <textarea class="plan-note-inp" rows="6" data-k="${noteKey}" placeholder="${placeholders[2]}">${escAttr(plan[noteKey] || "")}</textarea>
    `;
    el.querySelectorAll("[data-k]").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        plan[e.target.dataset.k] = e.target.value;
        saveState(state);
      });
    });
  }

  // 渲染参考布置缩略图（未连接云同步时保持隐藏）
  function renderInspirations(show) {
    const title = document.getElementById("refTitle");
    const el = document.getElementById("refGallery");
    if (!title || !el) return;
    title.hidden = !show;
    el.hidden = !show;
    if (!show) {
      el.innerHTML = "";
      return;
    }
    const tiles = REF_IMAGES.map((img) => {
      const src = encodeURI(img.src); // 中文路径转义
      return `<a class="ref-tile" href="${src}" target="_blank" rel="noreferrer"><img src="${src}" alt="${escAttr(img.caption)}" loading="lazy" /><span>${img.caption}</span></a>`;
    }).join("");
    el.innerHTML = `<div class="ref-tiles">${tiles}</div>`;
  }

  // 已定方案页全量渲染
  function renderVenuePage(state) {
    const authed = isAuthorized(); // 是否已接入私有云或本地打开
    const plan = state.plan || (state.plan = {});
    if (authed && !plan.venueName && !plan.venueNote) {
      Object.assign(plan, DEFAULT_PLAN);
      saveState(state);
      const sub = document.getElementById("brandSub");
      if (sub) sub.textContent = plan.venueName;
    }
    renderPlanCard("confirmedVenue", state, ["venueName", "venueStatus", "venueNote"], [
      "已定场地名称",
      "状态（如：已签合同）",
      "记录婚礼日期、合同金额、房晚与餐饮、付款节点、权益等…"
    ]);
    renderPlanCard("confirmedPlanner", state, ["plannerName", "plannerStatus", "plannerNote"], [
      "已定策划团队（定稿后填写）",
      "状态（如：待定稿 / 已定稿）",
      "记录策划报价、场布方案、四大金刚、对接人等…"
    ]);
    renderInspirations(authed);
  }

  return { renderVenuePage };
})();
