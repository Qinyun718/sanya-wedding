// ---------------------------------------------------------------------------
// 本地文件自动保存模块：
// 1) 通过本地脚本（http://127.0.0.1）打开时，自动静默读写「备婚数据.json」
// 2) 直接双击 html 打开时，可用浏览器原生 File System Access API 绑定「备婚数据.json」自动写盘
// 文档依据：https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API
// ---------------------------------------------------------------------------
window.AppFileSync = (function () {
  const DATA_FILENAME = "备婚数据.json"; // 默认保存到同目录的数据文件名
  const API_URL = "/api/state"; // 本地服务读写接口
  const IDB_NAME = "sanya_wedding_fs_v1"; // 保存文件句柄的 IndexedDB 名称
  const IDB_KEY = "backup_file_handle"; // IndexedDB 键名

  let mode = "local"; // 当前模式：local(仅浏览器缓存) | server(本地服务自动写盘) | fsapi(已绑定本地文件)
  let fileHandle = null; // File System Access API 文件句柄
  let pendingHandle = null; // 上次记住但需点击续权的文件句柄
  let saveTimer = null; // 防抖写入计时器
  let lastSavedText = ""; // 最近一次保存时间文案

  // 判断当前是否由本地 Python 服务托管
  const isLocalServer = () => location.protocol === "http:" && (location.hostname === "127.0.0.1" || location.hostname === "localhost");
  // 判断浏览器是否支持原生文件保存 API（Chrome / Edge / Arc）
  const supportsFsApi = () => typeof window.showSaveFilePicker === "function";

  // 读写 IndexedDB 中的文件句柄（便于下次打开直接续连）
  function withIdb(rw, fn) {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("kv");
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        const tx = req.result.transaction("kv", rw); // 事务对象
        const out = fn(tx.objectStore("kv"));
        tx.oncomplete = () => resolve(out ? out.result ?? null : null);
        tx.onerror = () => resolve(null);
      };
    });
  }

  // 更新顶栏自动保存按钮文案与绿点状态
  function updateBadge(text, active) {
    const btn = document.getElementById("btnAutoSave");
    if (!btn) return;
    btn.textContent = text;
    btn.classList.toggle("sync-on", Boolean(active));
  }

  // 格式化当前时分秒，用于提示最后写入时间
  function nowTime() {
    return new Date().toTimeString().slice(0, 8);
  }

  // 实际执行写盘（本地服务 POST 或 File System Access API 写入）
  async function writeNow(state) {
    const payload = JSON.stringify(state, null, 2); // 格式化 JSON 文本
    try {
      if (mode === "server") {
        const res = await fetch(API_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: payload });
        if (!res.ok) throw new Error("server write failed");
        lastSavedText = nowTime();
        updateBadge(`● 已自动存盘 ${lastSavedText}`, true);
      } else if (mode === "fsapi" && fileHandle) {
        const writable = await fileHandle.createWritable(); // 获取可写流
        await writable.write(payload);
        await writable.close();
        lastSavedText = nowTime();
        updateBadge(`● 已存 ${fileHandle.name} ${lastSavedText}`, true);
      }
    } catch {
      updateBadge("自动保存暂停（点此重连）", false);
    }
  }

  // 防抖触发自动写盘（每次编辑 400ms 后自动落盘）
  function scheduleSave(state) {
    if (mode !== "server" && mode !== "fsapi") return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => writeNow(state), 400);
  }

  // 尝试探测本地服务或读取已记住的文件句柄，并回调最新磁盘数据
  async function init(getState, onRemoteState) {
    if (isLocalServer()) {
      try {
        const res = await fetch(API_URL, { cache: "no-store" });
        if (res.ok) {
          mode = "server";
          const data = await res.json(); // 磁盘中已有数据（若首次为空则为 null）
          if (data && typeof data === "object") {
            onRemoteState(data);
            updateBadge(`● 已连接 ${DATA_FILENAME}`, true);
          } else {
            await writeNow(getState()); // 首次启动时把浏览器已有修改直接落盘
          }
          return;
        }
      } catch {
        // 非本地保存服务（例如普通静态预览）时回落浏览器模式
      }
    }

    if (!supportsFsApi()) {
      updateBadge("仅浏览器自动保存", false);
      return;
    }

    const savedHandle = await withIdb("readonly", (s) => s.get(IDB_KEY)); // 上次绑定的文件句柄
    if (savedHandle && typeof savedHandle.queryPermission === "function") {
      pendingHandle = savedHandle;
      if ((await savedHandle.queryPermission({ mode: "readwrite" })) === "granted") {
        fileHandle = savedHandle;
        mode = "fsapi";
        updateBadge(`● 自动保存：${fileHandle.name}`, true);
        return;
      }
      updateBadge(`续连 ${savedHandle.name}`, false);
      return;
    }
    updateBadge("绑定自动保存文件", false);
  }

  // 用户点击顶栏按钮：绑定「备婚数据.json」或续权并立即写入当前最新数据
  async function bindOrSync(getState, onRemoteState) {
    const showToast = window.AppStore.showToast;
    if (mode === "server") {
      await writeNow(getState());
      showToast(`已立刻保存到 ${DATA_FILENAME}`);
      return;
    }
    if (!supportsFsApi()) {
      showToast("当前浏览器不支持直接写文件，请双击「双击打开工作台（自动保存）.command」或点导出备份");
      return;
    }
    try {
      // 如果上次绑定过文件且待续权，优先直接续权
      if (!fileHandle && pendingHandle) {
        const perm = await pendingHandle.requestPermission({ mode: "readwrite" });
        if (perm === "granted") {
          fileHandle = pendingHandle;
          mode = "fsapi";
          await writeNow(getState());
          showToast(`已续连并写入 ${fileHandle.name}，后续编辑全部自动保存`);
          return;
        }
      }
      // 选择或新建本地保存文件（默认建议存为 备婚数据.json）
      const handle = await window.showSaveFilePicker({
        suggestedName: DATA_FILENAME,
        types: [{ description: "备婚数据 JSON", accept: { "application/json": [".json"] } }]
      });
      fileHandle = handle;
      pendingHandle = handle;
      mode = "fsapi";
      await withIdb("readwrite", (s) => s.put(handle, IDB_KEY));
      await writeNow(getState());
      showToast(`已绑定 ${handle.name}，以后每次修改都会自动保存到此文件`);
    } catch (err) {
      if (err && err.name !== "AbortError") showToast("绑定失败，可用右上角导出备份");
    }
  }

  return { init, scheduleSave, bindOrSync };
})();
