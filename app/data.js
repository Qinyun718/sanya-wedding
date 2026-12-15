// ---------------------------------------------------------------------------
// 静态骨架：仅定义 4 个通用预算板块与记账分类（不包含任何个人真实数据）
// 真实数据仅保存在用户本机浏览器及私有 GitHub Gist 云端
// ---------------------------------------------------------------------------
window.WEDDING_DATA = {
  // 四个核心预算板块（默认空白，实际数值由本地或私有云同步加载）
  sections: [
    { id: "hotelPkg", name: "酒店与场地", color: "#3b6a61", budget: 0, todos: [] },
    { id: "decor", name: "策划与布置", color: "#7a9e8f", budget: 0, todos: [] },
    { id: "media", name: "四大金刚", color: "#c8963e", budget: 0, todos: [] },
    { id: "travel", name: "礼服 · 宾客行程 · 伴手礼", color: "#c46d58", budget: 0, todos: [] }
  ],

  // 仅用于记账的额外分类（不占首页预算卡片，记账后计入总支出）
  extraExpenseCats: [{ id: "other", name: "其他" }],

  // 默认流水为空
  defaultExpenses: []
};
