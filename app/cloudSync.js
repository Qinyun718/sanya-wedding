// ---------------------------------------------------------------------------
// GitHub 未列出 Gist 多设备云同步（免费、纯前端、凭据仅存当前设备浏览器）
// 官方接口文档：https://docs.github.com/en/rest/gists/gists
// ---------------------------------------------------------------------------
window.AppCloudSync = (function () {
  const CFG_KEY = "sanya_wedding_cloud_v1"; // 本地保存的云同步配置键（不上传仓库）
  const FILE_NAME = "wedding-data.json"; // Gist 内的数据文件名
  const API_BASE = "https://api.github.com/gists"; // GitHub Gists REST API 基址
  const ONLINE_URL = "https://qinyun718.github.io/sanya-wedding/"; // 线上 GitHub Pages 地址
  let pushTimer = null; // 推送防抖定时器
  let lastSyncedAt = 0; // 上次与云端对齐的时间戳
  let getStateFn = null; // 获取当前状态的回调
  let onRemoteFn = null; // 应用云端新状态的回调

  // 读取本地云同步配置 { token, gistId }
  function loadCfg() {
    try {
      const raw = localStorage.getItem(CFG_KEY); // 本地配置 JSON
      return raw ? JSON.parse(raw) : { token: "", gistId: "" };
    } catch {
      return { token: "", gistId: "" };
    }
  }

  // 保存本地云同步配置
  function saveCfg(cfg) {
    clearTimeout(pushTimer);
    localStorage.setItem(CFG_KEY, JSON.stringify({ token: cfg.token || "", gistId: cfg.gistId || "" }));
  }

  // 清除本地云同步配置
  function clearCfg() {
    clearTimeout(pushTimer);
    pending = false;
    localStorage.removeItem(CFG_KEY);
    lastSyncedAt = 0;
  }

  // 更新顶栏「云同步」按钮显示状态
  function setBtn(text, active) {
    const btn = document.getElementById("btnCloudSync"); // 顶栏云同步按钮
    if (!btn) return;
    btn.textContent = text;
    btn.classList.toggle("sync-on", !!active);
  }

  // 轻量提示
  function toast(msg) {
    if (window.AppStore) window.AppStore.showToast(msg);
  }

  // 封装 GitHub Gist API 请求
  async function api(path, method, token, body) {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => ""); // 错误详情
      throw new Error(`HTTP ${res.status}${errText ? `: ${errText.slice(0, 80)}` : ""}`);
    }
    return res.json();
  }

  // 同一页面的读写按顺序执行，切换设备时先检查云端版本。
  let pending = false;
  let queue = Promise.resolve();
  function enqueue(fn) {
    queue = queue.then(fn, fn);
    return queue;
  }

  async function readRecord(cfg) {
    if (!/^[a-f0-9]+$/i.test(cfg.gistId)) throw new Error("请检查 Gist ID");
    const gist = await api(`/${cfg.gistId}`, "GET", cfg.token);
    if (gist.public) throw new Error("不能向公开 Gist 同步婚礼资料");
    const file = gist.files && gist.files[FILE_NAME];
    if (!file || !file.content || file.truncated) throw new Error("云档缺失或不完整，已停止同步");
    const value = JSON.parse(file.content);
    if (!value || !Array.isArray(value.guests) || !Array.isArray(value.expenses) || !Array.isArray(value.todos))
      throw new Error("云档格式不完整");
    return value;
  }

  function conflict() {
    setBtn("☁️ 待核对", false);
    toast("本机与云端不同，已暂停覆盖。请先导出备份，再到云同步核对。");
    return false;
  }

  function pull(force) {
    const cfg = loadCfg();
    if (!cfg.token || !cfg.gistId) return Promise.resolve(false);
    return enqueue(async () => {
      if (cfg.gistId !== loadCfg().gistId) return false;
      setBtn("☁️ 同步中…", true);
      try {
        const parsed = await readRecord(cfg);
        if (cfg.gistId !== loadCfg().gistId) return false;
        const remoteAt = Number(parsed._updatedAt) || 0;
        const localAt = Number(getStateFn()?._updatedAt) || 0;
        if (pending && !force) {
          if (remoteAt !== lastSyncedAt) return conflict();
          setBtn("☁️ 待上传", false);
          return false;
        }
        if (force && (pending || localAt > remoteAt) &&
          !confirm("本机有较新或未上传的改动。拉取将覆盖本机内容，确定继续吗？")) return conflict();
        if (force || remoteAt > localAt) {
          clearTimeout(pushTimer);
          pending = false;
          lastSyncedAt = remoteAt;
          onRemoteFn(parsed);
          setBtn("☁️ 已同步", true);
          return true;
        }
        if (localAt > remoteAt) return conflict();
        lastSyncedAt = remoteAt;
        setBtn("☁️ 已同步", true);
        return false;
      } catch (e) {
        setBtn("☁️ 同步失败", false);
        if (force) toast(`拉取失败：${e.message}`);
        return false;
      }
    });
  }

  function pushNow(state, silent) {
    const cfg = loadCfg();
    if (!cfg.token) return Promise.resolve(false);
    return enqueue(async () => {
      if (cfg.gistId !== loadCfg().gistId || state !== getStateFn()) return false;
      setBtn("☁️ 同步中…", true);
      try {
        if (cfg.gistId) {
          const previous = await readRecord(cfg);
          if (cfg.gistId !== loadCfg().gistId || state !== getStateFn()) return false;
          const remoteAt = Number(previous._updatedAt) || 0;
          if (remoteAt !== lastSyncedAt) {
            if (silent || !confirm("云端已有不同版本，确定使用本机数据覆盖云端吗？")) return conflict();
            state._updatedAt = Math.max(remoteAt + 1, Date.now());
            window.AppStore.saveState(state, true);
          }
        }
        const stamp = Number(state._updatedAt) || Date.now();
        const content = JSON.stringify({...state, _updatedAt:stamp}, null, 2);
        if (new Blob([content]).size > 950000) throw new Error("云档过大，请先导出备份");
        const files = { [FILE_NAME]: {content} };
        if (!cfg.gistId) {
          const created = await api("", "POST", cfg.token, {
            description: "Wedding Workbench Sync", public: false, files
          });
          cfg.gistId = created.id;
          saveCfg(cfg);
        } else {
          await api(`/${cfg.gistId}`, "PATCH", cfg.token, { files });
        }
        lastSyncedAt = stamp;
        pending = Number(getStateFn()?._updatedAt) > stamp;
        setBtn(pending ? "☁️ 待上传" : "☁️ 已同步", !pending);
        if (!silent) toast("已同步到云端");
        return true;
      } catch (e) {
        setBtn("☁️ 同步失败", false);
        if (!silent) toast(`同步失败：${e.message}`);
        return false;
      }
    });
  }

  function schedulePush(state) {
    const cfg = loadCfg();
    if (!cfg.token || !cfg.gistId) return;
    pending = true;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushNow(state, true), 1200);
  }

  // 生成可私发给另一台设备的同步码（Base64 编码）
  function encodeCode(cfg) {
    return btoa(JSON.stringify({ t: cfg.token, g: cfg.gistId }));
  }

  // 解析同步码
  function decodeCode(code) {
    const obj = JSON.parse(atob(code.trim())); // 解码后的配置对象
    if (typeof obj.t !== "string" || !obj.t || !/^[a-f0-9]+$/i.test(obj.g || "")) throw new Error("格式无效");
    return { token: obj.t, gistId: obj.g };
  }

  // 打开云同步配置弹窗
  function openModal() {
    const cfg = loadCfg(); // 当前已存配置
    const mask = document.getElementById("cloudModal"); // 弹窗遮罩
    if (!mask) return;
    document.getElementById("cloudToken").value = cfg.token || "";
    document.getElementById("cloudGistId").value = cfg.gistId || "";
    document.getElementById("cloudCodeInput").value = "";
    const connected = !!(cfg.token && cfg.gistId); // 是否已连接
    document.getElementById("cloudConnectedOps").hidden = !connected;
    mask.hidden = false;
  }

  // 关闭弹窗
  function closeModal() {
    const mask = document.getElementById("cloudModal"); // 弹窗遮罩
    if (mask) mask.hidden = true;
  }

  // 绑定弹窗按钮事件
  function bindModal() {
    const mask = document.getElementById("cloudModal"); // 弹窗遮罩
    if (!mask) return;
    document.getElementById("btnCloudClose").addEventListener("click", closeModal);
    mask.addEventListener("click", (e) => {
      if (e.target === mask) closeModal();
    });

    // 粘贴另一台设备的同步码一键填入
    document.getElementById("btnCloudApplyCode").addEventListener("click", async () => {
      const code = document.getElementById("cloudCodeInput").value; // 同步码输入框的值
      if (!code.trim()) return;
      try {
        const parsed = decodeCode(code);
        saveCfg(parsed);
        document.getElementById("cloudToken").value = parsed.token;
        document.getElementById("cloudGistId").value = parsed.gistId;
        const ok = await pull(true);
        if (ok) {
          toast("已连接并同步最新数据");
          closeModal();
        }
      } catch {
        toast("同步码格式不对");
      }
    });

    // 保存 Token / Gist ID 并连接（Gist ID 留空则首次自动新建私密 Gist）
    document.getElementById("cloudForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = document.getElementById("cloudToken").value.trim(); // GitHub Token
      const gistId = document.getElementById("cloudGistId").value.trim(); // 可选 Gist ID
      if (!token) return;
      saveCfg({ token, gistId });
      if (!gistId) {
        const ok = await pushNow(getStateFn ? getStateFn() : {}, false);
        if (ok) {
          document.getElementById("cloudGistId").value = loadCfg().gistId;
          document.getElementById("cloudConnectedOps").hidden = false;
        }
      } else {
        const pulled = await pull(true);
        if (pulled) {
          toast("已拉取云端最新数据");
          closeModal();
        }
      }
    });

    // 复制一键同步链接（直接发给另一台设备，点开即自动接入，无需填任何东西）
    document.getElementById("btnCloudCopyCode").addEventListener("click", async () => {
      const cfg = loadCfg();
      if (!cfg.token || !cfg.gistId) return;
      if (!confirm("链接含 GitHub 访问令牌。请只在自己的设备间传递，确认复制吗？")) return;
      const base = location.protocol.startsWith("http") && !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)
        ? `${location.origin}${location.pathname}`
        : ONLINE_URL; // 本地打开时也直接生成线上专属链接
      const link = `${base}#sync=${encodeURIComponent(encodeCode(cfg))}`; // 一键接入链接
      try {
        await navigator.clipboard.writeText(link);
        toast("已复制，仅供本人设备使用");
      } catch {
        prompt("请复制下面的一键同步链接（切勿公开发布）：", link);
      }
    });

    document.getElementById("btnCloudPull").addEventListener("click", async () => {
      if (await pull(true)) toast("已拉取云端最新");
    });

    document.getElementById("btnCloudPush").addEventListener("click", async () => {
      await pushNow(getStateFn ? getStateFn() : {}, false);
    });

    document.getElementById("btnCloudDisconnect").addEventListener("click", () => {
      clearCfg();
      setBtn("☁️ 云同步", false);
      closeModal();
      toast("已断开本设备云同步");
    });
  }

  // 读取地址栏 #sync= 一键接入参数（存入本机后立即清除地址栏，不留痕迹）
  function consumeHashLink() {
    const match = (location.hash || "").match(/sync=([^&]+)/); // 匹配一键同步参数
    if (!match) return false;
    try {
      const parsed = decodeCode(decodeURIComponent(match[1])); // 解析 Token 与 Gist ID
      saveCfg(parsed);
      history.replaceState(null, "", location.pathname + location.search);
      return true;
    } catch {
      return false;
    }
  }

  // 初始化：优先处理一键同步链接，自动拉取云端最新 + 切回页面时静默检查更新
  function init(getState, onRemote) {
    getStateFn = getState;
    lastSyncedAt = Number(getState()?._updatedAt) || 0;
    onRemoteFn = onRemote;
    bindModal();
    const fromLink = consumeHashLink(); // 是否通过一键链接首次接入
    const cfg = loadCfg();
    if (cfg.token && cfg.gistId) {
      pull(fromLink).then((updated) => {
        if (updated) toast(fromLink ? "已自动接通云同步并加载最新数据" : "已同步云端最新");
      });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        const cur = loadCfg();
        if (cur.token && cur.gistId) {
          pull(false).then((updated) => {
            if (updated) toast("已同步云端最新");
          });
        }
      }
    });
  }

  // 当前设备是否已连接私有云同步
  function isConnected() {
    const cfg = loadCfg();
    return Boolean(cfg.token && cfg.gistId);
  }

  return { init, openModal, schedulePush, pull, pushNow, isConnected };
})();
