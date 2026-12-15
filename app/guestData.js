// ---------------------------------------------------------------------------
// 宾客名单与房餐核算通用配置（不包含任何个人名单或真实报价）
// ---------------------------------------------------------------------------
window.GUEST_DATA = {
  // 通用默认分组（若已同步的名单包含自定义分组，界面会自动显示）
  groups: ["家人", "朋友", "同事", "其他"],

  // 房型选项
  roomTypes: ["普通房", "别墅"],

  // 确认状态（value 存数据，level 控制颜色）
  statuses: [
    { value: "已确认", label: "✅ 已确认", level: "ok" },
    { value: "待确认", label: "🟡 待确认", level: "warn" },
    { value: "未确认", label: "⚪ 未确认", level: "muted" },
    { value: "不来了", label: "❌ 不来了", level: "no" }
  ],

  // 默认房餐核算参数（全 0 空白，连接云同步后自动加载真实参数）
  westinPricing: {
    packagePrice: 0, // 套餐价（元）
    includedRoomNights: 0, // 套餐含普通房晚
    includedVillas: 0, // 套餐含别墅套数
    includedDinnerPax: 0, // 套餐含晚宴人数
    contractExtraNights: 0, // 合同已锁增订房晚
    contractExtraRate: 0, // 合同增订房晚单价
    extraRoomRate: 0, // 后续加房预估单价
    extraDinnerRate: 0, // 晚宴超额加人单价
    lunchTablePrice: 0, // 外食每桌单价
    lunchPaxPerTable: 10, // 每桌人数
    outsideMealCount: 0, // 外食顿数
    addCoupleDinner: false // 是否另计新人 2 位
  },

  // 初始宾客名单为空
  initialGuests: []
};
