// 案例只读取当前工作台的同步数据，公开页面不预置作品、评论或商家信息。
window.PlannerCases = (() => {
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const button = (cls, label, fn) => {
    const b = el("button", cls, label);
    b.type = "button";
    b.onclick = fn;
    return b;
  };
  function link(url, label) {
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" || !["www.xiaohongshu.com", "weibo.com", "www.sina.cn", "www.scjqwedding.com"].includes(u.host)) return null;
      const a = el("a", "", label + " ↗");
      a.target = "_blank";
      a.rel = "noreferrer noopener";
      a.href = u.href;
      return a;
    } catch { return null; }
  }
  function sources(item) {
    const box = el("div", "work-links");
    const a = link(item.url, item.xhs ? "小红书原帖" : "查看原文");
    if (a) box.append(a);
    if (item.xhs) {
      const q = encodeURIComponent(item.search || item.title);
      box.append(link("https://www.xiaohongshu.com/search_result?keyword=" + q, "搜标题"));
    }
    return box;
  }
  function zoom(name, pictures, index) {
    const modal = document.getElementById("workZoom");
    const view = modal.querySelector(".work-view");
    const idx = modal.querySelector("strong");
    const previous = modal.querySelector(".work-prev");
    const next = modal.querySelector(".work-next");
    function show(i) {
      index = (i + pictures.length) % pictures.length;
      const p = pictures[index];
      const img = el("img");
      img.src = p.preview;
      img.alt = p.label;
      idx.textContent = name + "　" + (index+1) + " / " + pictures.length;
      view.replaceChildren(img, el("h3", "", p.label), el("p", "", p.item.text), sources(p.item));
      modal.scrollTop = 0;
    }
    previous.hidden = next.hidden = pictures.length < 2;
    previous.onclick = () => show(index - 1);
    next.onclick = () => show(index + 1);
    modal.onkeydown = e => {
      if (e.key === "ArrowLeft") previous.click();
      if (e.key === "ArrowRight") next.click();
    };
    modal.onclose = () => {
      view.replaceChildren();
      modal.onkeydown = modal.onclose = previous.onclick = next.onclick = null;
    };
    show(index);
    modal.showModal();
  }
  function add(row, item) {
    const r = item.review;
    if (!r || !Array.isArray(r.cases)) return;
    const panel = el("section","work-panel");
    const heading = el("div","work-lead");
    heading.append(el("b","",r.advice), el("span","",r.why));
    if (r.rank && r.fit) panel.append(el("div","work-rating","跟进顺序 " + r.rank + "　·　个人审美匹配 " + r.fit + " / 5"));
    panel.append(heading, el("p","work-cost",r.cost));
    if (r.message) {
      const note = el("div","work-message");
      note.append(el("b","","微信记录　"), document.createTextNode(r.message));
      panel.append(note);
    }
    const photos = [], gallery = el("div","work-photos"), refs = el("div","work-refs");
    r.cases.forEach(c => {
      if (!c || !c.title) return;
      const shots = Array.isArray(c.pics) ? c.pics.filter(p => /^data:image\/(webp|jpeg|png);base64,[a-z0-9+/]+=*$/i.test(p.preview)) : [];
      const tile = el("div",shots.length ? "work-card" : "work-ref");
      if (shots.length) {
        const strip = el("div","work-strip");
        shots.forEach(p => {
          const i = photos.push({...p,item:c})-1;
          const b = button("work-pic","", () => zoom(item.name,photos,i));
          b.setAttribute("aria-label", "放大查看 " + p.label);
          const img = el("img");
          img.src = p.preview;
          img.loading = "lazy";
          img.alt = p.label;
          b.append(img, el("span","",p.label));
          strip.append(b);
        });
        tile.append(strip);
        if (shots.length > 1) tile.classList.add("work-series");
      }
      const info = el("div","work-info");
      info.append(el("small","",c.by),el("h4","",c.title),el("p","",c.text),sources(c));
      tile.append(info);
      (shots.length ? gallery : refs).append(tile);
    });
    const count = r.cases.filter(c => c.xhs).length;
    const mini = el("span","work-count", photos.length + " 图 · " + count + " 篇小红书");
    row.querySelector(".offer-vendor").append(mini);
    if (photos.length) {
      const cover = el("img","work-cover");
      cover.src = photos[r.cover || 0]?.preview || photos[0].preview;
      cover.alt = "";
      row.querySelector(".offer-vendor").prepend(cover);
      const title = el("div","work-heading");
      title.append(el("b","","案例预览"),button("work-more","逐张看图　"+photos.length+" 张",()=>zoom(item.name,photos,0)));
      panel.append(title,gallery);
    }
    if (refs.childElementCount) panel.append(el("h4","work-sub","更多出处与反馈"),refs);
    if (r.question) {
      const ask = el("p","work-check");
      ask.append(el("b","","下一轮核对　"),document.createTextNode(r.question));
      panel.append(ask);
    }
    panel.append(el("h4","work-sub","更新询价记录"));
    row.querySelector(".offer-fields").before(panel);
  }
  function overview(state,rows) {
    const top = document.getElementById("workSummary");
    const summary = state.plannerReview;
    top.replaceChildren();
    top.hidden = !summary || !rows.some(r=>r.querySelector(".work-panel"));
    if (top.hidden) return;
    const intro = el("div");
    intro.append(el("b","",summary.title),el("p","",summary.detail),el("small","",summary.asOf));
    const toggle = button("work-more","展开全部案例",()=>{
      const visible = rows.filter(r=>!r.hidden);
      const open = visible.some(r=>!r.open);
      visible.forEach(r=>r.open=open);
    });
    function label() {
      toggle.textContent=rows.some(r=>!r.hidden && !r.open) ? "展开全部案例" : "收起全部案例";
    }
    rows.forEach(row=>row.ontoggle=label);
    top.append(intro,toggle);
    return label;
  }
  return {add, overview};
})();

// 场地、婚策与场景均从当前工作台数据读取。
window.AppVenueView = (function () {
  const { saveState, escAttr } = window.AppStore; // 持久化与转义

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

  function showDesign(state) {
    const design = state.plan?.design;
    const section = document.getElementById("designBlock");
    const gallery = document.getElementById("designGallery");
    gallery.replaceChildren();
    const scenes = Array.isArray(design?.scenes) ? design.scenes : [];
    section.hidden = !scenes.length;
    if (!scenes.length) return;
    const head = document.getElementById("designHeading");
    head.textContent = [design.title, design.version].filter(Boolean).join("　·　");
    const status = document.getElementById("seatSummary");
    const confirmed = state.guests.filter(g => g.status === "已确认");
    const total = key => confirmed.reduce((sum, g) => sum + (Number(g[key]) || 0), 0);
    const p = state.westinPricing;
    status.textContent = [
      design.seats ? "设计 " + design.seats + " 席" : "",
      "名单已确认 " + total("adults") + " 成人、" + total("kids") + " 儿童",
      p.includedDinnerPax ? "套餐含 " + p.includedDinnerPax + " 人" : "",
      "另计新人 " + (p.addCoupleDinner ? "已开启" : "未开启"),
      "儿童计费待核"
    ].filter(Boolean).join("　·　");
    document.getElementById("designFlow").textContent = design.flow || "";
    const dialog = document.getElementById("sceneDialog");
    scenes.forEach(scene => {
      if (!scene || !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(scene.preview)) return;
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "scene";
      const img = new Image();
      img.alt = "";
      img.src = scene.preview;
      const name = document.createElement("strong");
      name.textContent = scene.title;
      const caption = document.createElement("span");
      caption.textContent = scene.caption;
      tile.append(img, name, caption);
      tile.addEventListener("click", () => {
        dialog.querySelector("img").src = img.src;
        dialog.querySelector("img").alt = name.textContent;
        dialog.querySelector("h3").textContent = name.textContent;
        dialog.querySelector("p").textContent = caption.textContent;
        dialog.showModal();
      });
      gallery.appendChild(tile);
    });
  }

  function renderQuotes(state) {
    const area = document.getElementById("quoteBlock");
    const list = document.getElementById("quoteList");
    const actions = document.getElementById("quoteFilters");
    const items = Object.values(state.plannerNotes || {}).filter(item => item && item.name);
    area.hidden = items.length === 0;
    if (!items.length) return;
    const budget = Math.round((state.budget.decor + state.budget.media) * 10000);
    document.getElementById("quoteBudget").textContent =
      "布置及四大规划 ¥" + budget.toLocaleString("zh-CN") + "　·　询价不计入支出";
    const modes = ["书面报价", "微信初估", "待回复", "仅案例", "已暂停", "已选定"];
    let active = "";
    const rows = items.map(item => {
      const row = document.createElement("details");
      const status = modes.includes(item.status) ? item.status : "待回复";
      const fields = [["name", "婚策"], ["asOf", "记录时间"], ["amount", "金额或进度"],
        ["scope", "包含范围"], ["follow", "下一步"], ["note", "原始依据与补充"]];
      row.innerHTML = `
        <summary>
          <span class="offer-vendor"><b></b><small></small></span>
          <span class="badge"></span>
          <span class="offer-scope"><b></b><small></small></span>
          <span class="offer-next"></span>
        </summary>
        <div class="offer-fields">
          <label>状态<select data-field="status">${modes.map(m => `<option>${m}</option>`).join("")}</select></label>
          ${fields.map(([key,label],i) => `<label>${label}${i < 3
            ? `<input data-field="${key}">`
            : `<textarea rows="4" data-field="${key}"></textarea>`}</label>`).join("")}
        </div>`;
      function update() {
        row.querySelector(".offer-vendor b").textContent = item.name;
        row.querySelector(".offer-vendor small").textContent = item.asOf || "";
        const badge = row.querySelector(".badge");
        badge.textContent = item.status || status;
        badge.className = "badge " + (item.status === "待回复" ? "badge-warn" :
          ["已暂停", "仅案例"].includes(item.status) ? "badge-idle" : "badge-ok");
        row.querySelector(".offer-scope b").textContent = item.amount || "待报价";
        row.querySelector(".offer-scope small").textContent = item.scope || "";
        row.querySelector(".offer-next").textContent = item.follow || "";
      }
      update();
      row.querySelectorAll("[data-field]").forEach(control => {
        const key = control.dataset.field;
        control.value = key === "status" ? status : (item[key] || "");
        control.addEventListener("input", () => {
          item[key] = control.value;
          update();
          if (key === "status") filter("");
          saveState(state);
        });
      });
      window.PlannerCases?.add(row, item);
      return row;
    });
    const syncToggle = window.PlannerCases?.overview(state,rows);
    function filter(value) {
      active = value;
      actions.replaceChildren();
      ["", ...modes].forEach(mode => {
        const count = items.filter(i => !mode || (i.status || "待回复") === mode).length;
        if (!count) return;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = (mode || "全部") + " " + count;
        button.setAttribute("aria-pressed", String(mode === active));
        button.onclick = () => filter(mode);
        actions.append(button);
      });
      rows.forEach((row, i) => row.hidden = !!active && (items[i].status || "待回复") !== active);
      syncToggle?.();
    }
    list.replaceChildren(...rows);
    filter("");
  }

  function renderVenuePage(state) {
    renderPlanCard("confirmedVenue", state, ["venueName", "venueStatus", "venueNote"], [
      "场地名称", "场地状态", "记录日期、房晚、餐饮和付款节点"
    ]);
    renderPlanCard("confirmedPlanner", state, ["plannerName", "plannerStatus", "plannerNote"], [
      "策划团队或当前阶段", "合作进度", "记录场布思路与比价条件"
    ]);
    showDesign(state);
    renderQuotes(state);
    renderInspirations(isAuthorized());
    document.getElementById("oldIdeas").hidden = !isAuthorized();
  }
  return { renderVenuePage };
})();
