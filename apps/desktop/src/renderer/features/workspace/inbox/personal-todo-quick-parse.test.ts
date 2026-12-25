import { localDeadline } from "@pibot/client-core";
import { describe, expect, it } from "vitest";
import { parseQuickTodo, quickDateChoices } from "./personal-todo-quick-parse.ts";

// Thursday, Dec 24, 2026 at 10:00 local time.
const NOW = new Date(2026, 11, 24, 10, 0, 0);

describe("parseQuickTodo", () => {
  it("parses attached Chinese relative dates and weekdays with dayparts", () => {
    expect(parseQuickTodo("明天下午 3 点 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天 下午 3 点 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("下周一晚上 8 点 读书", NOW)).toEqual({
      title: "读书",
      dueAt: localDeadline("2026-12-28", "20:00"),
    });
    expect(parseQuickTodo("周五下午 3 点 交稿", NOW)).toEqual({
      title: "交稿",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("后天上午 10 点半 复盘", NOW)).toEqual({
      title: "复盘",
      dueAt: localDeadline("2026-12-26", "10:30"),
    });
  });

  it("handles no-space Chinese times, minutes, colon times, and before suffixes", () => {
    expect(parseQuickTodo("明天下午3点", NOW)).toEqual({
      title: "明天下午3点",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天 下午 3:30 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3:30 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("下午 3 点 30 分 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("明天下午 3 点前 交稿", NOW)).toEqual({
      title: "交稿",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午 3 点前往机场", NOW)).toEqual({
      title: "前往机场",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午 3 点钟 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("下午 3 点 5 个人开会", NOW)).toEqual({
      title: "5 个人开会",
      dueAt: localDeadline("2026-12-24", "15:00"),
    });
    expect(parseQuickTodo("下午 3 点 5 分钟汇报", NOW)).toEqual({
      title: "5 分钟汇报",
      dueAt: localDeadline("2026-12-24", "15:00"),
    });
    expect(parseQuickTodo("明天下午 3 点 30 分钟跑步", NOW)).toEqual({
      title: "30 分钟跑步",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点5个人开会", NOW)).toEqual({
      title: "5个人开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点半导体研讨会", NOW)).toEqual({
      title: "半导体研讨会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点半 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半分享会", NOW)).toEqual({
      title: "分享会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半数学课", NOW)).toEqual({
      title: "数学课",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半程序评审", NOW)).toEqual({
      title: "程序评审",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半路演", NOW)).toEqual({
      title: "路演",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半年会彩排", NOW)).toEqual({
      title: "年会彩排",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("今晚8点半看电影", NOW)).toEqual({
      title: "看电影",
      dueAt: localDeadline("2026-12-24", "20:30"),
    });
    expect(parseQuickTodo("下午3点半开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点半之前 交稿", NOW)).toEqual({
      title: "交稿",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点之前交稿", NOW)).toEqual({
      title: "交稿",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点分享会", NOW)).toEqual({
      title: "分享会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("今晚8点点外卖", NOW)).toEqual({
      title: "点外卖",
      dueAt: localDeadline("2026-12-24", "20:00"),
    });
    expect(parseQuickTodo("明天下午3点30开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30周会", NOW)).toEqual({
      title: "周会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30项目评审", NOW)).toEqual({
      title: "项目评审",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("下午3点30 分享会", NOW)).toEqual({
      title: "分享会",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30 分析数据", NOW)).toEqual({
      title: "分析数据",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分分析数据", NOW)).toEqual({
      title: "分析数据",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("下午3点30分开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点5分开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:05"),
    });
    expect(parseQuickTodo("明天下午 3 点 30 分开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点 30分开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分别忘了吃药", NOW)).toEqual({
      title: "别忘了吃药",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分支付房租", NOW)).toEqual({
      title: "支付房租",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分组织会议", NOW)).toEqual({
      title: "组织会议",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分享会", NOW)).toEqual({
      title: "分享会",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分析数据", NOW)).toEqual({
      title: "分析数据",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30分组讨论", NOW)).toEqual({
      title: "分组讨论",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30页面评审", NOW)).toEqual({
      title: "页面评审",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点30人事会议", NOW)).toEqual({
      title: "人事会议",
      dueAt: localDeadline("2026-12-25", "15:30"),
    });
    expect(parseQuickTodo("明天下午3点5 分钟汇报", NOW)).toEqual({
      title: "5 分钟汇报",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点30 分钟跑步", NOW)).toEqual({
      title: "30 分钟跑步",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点5 个人开会", NOW)).toEqual({
      title: "5 个人开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点30个人开会", NOW)).toEqual({
      title: "30个人开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点20人开会", NOW)).toEqual({
      title: "20人开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点30秒演讲", NOW)).toEqual({
      title: "30秒演讲",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点12楼开会", NOW)).toEqual({
      title: "12楼开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点10位客户拜访", NOW)).toEqual({
      title: "10位客户拜访",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点100米决赛", NOW)).toEqual({
      title: "100米决赛",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("下周一晚上8点120分钟培训", NOW)).toEqual({
      title: "120分钟培训",
      dueAt: localDeadline("2026-12-28", "20:00"),
    });
    expect(parseQuickTodo("明晚8点100 份材料", NOW)).toEqual({
      title: "100 份材料",
      dueAt: localDeadline("2026-12-25", "20:00"),
    });
    expect(parseQuickTodo("下午3点100 个人开会", NOW)).toEqual({
      title: "100 个人开会",
      dueAt: localDeadline("2026-12-24", "15:00"),
    });
    expect(parseQuickTodo("明天下午3点100个人开会", NOW)).toEqual({
      title: "100个人开会",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("明天 10 点 5 分钟汇报", NOW)).toEqual({
      title: "5 分钟汇报",
      dueAt: localDeadline("2026-12-25", "10:00"),
    });
  });

  it("handles contracted day+daypart and noon/midnight daypart semantics", () => {
    expect(parseQuickTodo("今晚 8 点 读书", NOW)).toEqual({
      title: "读书",
      dueAt: localDeadline("2026-12-24", "20:00"),
    });
    expect(parseQuickTodo("明早 9 点 晨会", NOW)).toEqual({
      title: "晨会",
      dueAt: localDeadline("2026-12-25", "09:00"),
    });
    expect(parseQuickTodo("明天中午 12 点 吃饭", NOW)).toEqual({
      title: "吃饭",
      dueAt: localDeadline("2026-12-25", "12:00"),
    });
    expect(parseQuickTodo("明天中午 1 点 咖啡", NOW)).toEqual({
      title: "咖啡",
      dueAt: localDeadline("2026-12-25", "13:00"),
    });
    expect(parseQuickTodo("明天凌晨 1 点 发版", NOW)).toEqual({
      title: "发版",
      dueAt: localDeadline("2026-12-25", "01:00"),
    });
    expect(parseQuickTodo("明天傍晚 6 点 跑步", NOW)).toEqual({
      title: "跑步",
      dueAt: localDeadline("2026-12-25", "18:00"),
    });
    expect(parseQuickTodo("今天晚上 12 点 截止", NOW)).toEqual({
      title: "截止",
      dueAt: localDeadline("2026-12-25", "00:00"),
    });
    expect(parseQuickTodo("明天凌晨 12 点 值班", NOW)).toEqual({
      title: "值班",
      dueAt: localDeadline("2026-12-25", "00:00"),
    });
  });

  it("avoids false positives on ordinary Chinese prose and invalid times", () => {
    expect(parseQuickTodo("明天下午茶安排", NOW)).toEqual({
      title: "明天下午茶安排",
      dueAt: null,
    });
    expect(parseQuickTodo("今天晚上吃什么", NOW)).toEqual({
      title: "今天晚上吃什么",
      dueAt: null,
    });
    expect(parseQuickTodo("今天的3点建议", NOW)).toEqual({
      title: "今天的3点建议",
      dueAt: null,
    });
    expect(parseQuickTodo("讨论明天下午 3 点的会", NOW)).toEqual({
      title: "讨论明天下午 3 点的会",
      dueAt: null,
    });
    expect(parseQuickTodo("今晚吃什么", NOW)).toEqual({
      title: "今晚吃什么",
      dueAt: null,
    });
    expect(parseQuickTodo("下午茶计划", NOW)).toEqual({
      title: "下午茶计划",
      dueAt: null,
    });
    expect(parseQuickTodo("下午 25 点 开会", NOW)).toEqual({
      title: "下午 25 点 开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午25点 开会", NOW)).toEqual({
      title: "明天下午25点 开会",
      dueAt: null,
    });
    expect(parseQuickTodo("下周一晚上8:70 读书", NOW)).toEqual({
      title: "下周一晚上8:70 读书",
      dueAt: null,
    });
    expect(parseQuickTodo("明晚8点75分 看书", NOW)).toEqual({
      title: "明晚8点75分 看书",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3个人开会", NOW)).toEqual({
      title: "明天下午3个人开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明晚8点750分 看书", NOW)).toEqual({
      title: "明晚8点750分 看书",
      dueAt: null,
    });
    expect(parseQuickTodo("明晚8点 750分 看书", NOW)).toEqual({
      title: "明晚8点 750分 看书",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点 750分 开会", NOW)).toEqual({
      title: "明天下午3点 750分 开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午 3 点 75 分 开会", NOW)).toEqual({
      title: "明天下午 3 点 75 分 开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点75分分享会", NOW)).toEqual({
      title: "明天下午3点75分分享会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点75分开会", NOW)).toEqual({
      title: "明天下午3点75分开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点 75分开会", NOW)).toEqual({
      title: "明天下午3点 75分开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点75开会", NOW)).toEqual({
      title: "明天下午3点75开会",
      dueAt: null,
    });
    expect(parseQuickTodo("明天下午3点60之前 交稿", NOW)).toEqual({
      title: "明天下午3点60之前 交稿",
      dueAt: null,
    });
    expect(parseQuickTodo("明晚8点75看书", NOW)).toEqual({
      title: "明晚8点75看书",
      dueAt: null,
    });
    expect(parseQuickTodo("下午 3 点 75 分 开会", NOW)).toEqual({
      title: "下午 3 点 75 分 开会",
      dueAt: null,
    });
  });

  it("preserves existing Chinese and English date/time behavior", () => {
    expect(parseQuickTodo("明天 10 点 发周报", NOW)).toEqual({
      title: "发周报",
      dueAt: localDeadline("2026-12-25", "10:00"),
    });
    expect(parseQuickTodo("明天 10点30 发周报", NOW)).toEqual({
      title: "发周报",
      dueAt: localDeadline("2026-12-25", "10:30"),
    });
    expect(parseQuickTodo("明天10点30 发周报", NOW)).toEqual({
      title: "发周报",
      dueAt: localDeadline("2026-12-25", "10:30"),
    });
    expect(parseQuickTodo("10点30 开会", NOW)).toEqual({
      title: "开会",
      dueAt: localDeadline("2026-12-24", "10:30"),
    });
    expect(parseQuickTodo("下午3点30 名单确认", NOW)).toEqual({
      title: "名单确认",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("下午3点30 个税申报", NOW)).toEqual({
      title: "个税申报",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("下午3点30 页面评审", NOW)).toEqual({
      title: "页面评审",
      dueAt: localDeadline("2026-12-24", "15:30"),
    });
    expect(parseQuickTodo("明天 10点30 元旦活动彩排", NOW)).toEqual({
      title: "元旦活动彩排",
      dueAt: localDeadline("2026-12-25", "10:30"),
    });
    expect(parseQuickTodo("明天 10点30 个人总结", NOW)).toEqual({
      title: "个人总结",
      dueAt: localDeadline("2026-12-25", "10:30"),
    });
    expect(parseQuickTodo("明天 10点5 个人所得税申报", NOW)).toEqual({
      title: "个人所得税申报",
      dueAt: localDeadline("2026-12-25", "10:05"),
    });
    expect(parseQuickTodo("下午3点5 个人总结", NOW)).toEqual({
      title: "个人总结",
      dueAt: localDeadline("2026-12-24", "15:05"),
    });
    expect(parseQuickTodo("10点30 名单核对", NOW)).toEqual({
      title: "名单核对",
      dueAt: localDeadline("2026-12-24", "10:30"),
    });
    expect(parseQuickTodo("周五前 交方案", NOW)).toEqual({
      title: "交方案",
      dueAt: "2026-12-25",
    });
    expect(parseQuickTodo("tomorrow 3pm standup", NOW)).toEqual({
      title: "standup",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("next Monday 14:30 review", NOW)).toEqual({
      title: "review",
      dueAt: localDeadline("2026-12-28", "14:30"),
    });
    expect(parseQuickTodo("   ", NOW)).toEqual({ title: "", dueAt: null });
  });

  it("removes only the matched span when an earlier title word shares the same prefix", () => {
    expect(parseQuickTodo("核对 明天下午茶菜单 明天下午 3 点 备料", NOW)).toEqual({
      title: "核对 明天下午茶菜单 备料",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("核对 明天下午茶菜单 明天 备料", NOW)).toEqual({
      title: "核对 明天下午茶菜单 备料",
      dueAt: "2026-12-25",
    });
    expect(parseQuickTodo("讨论 周五活动方案 周五 交稿", NOW)).toEqual({
      title: "讨论 周五活动方案 交稿",
      dueAt: "2026-12-25",
    });
    expect(parseQuickTodo("核对 3 点建议 3 点 开会", NOW)).toEqual({
      title: "核对 3 点建议 开会",
      dueAt: localDeadline("2026-12-24", "03:00"),
    });
    expect(parseQuickTodo("review tomorrowland tomorrow 3pm", NOW)).toEqual({
      title: "review tomorrowland",
      dueAt: localDeadline("2026-12-25", "15:00"),
    });
    expect(parseQuickTodo("check 14:300 ticket 14:30 review", NOW)).toEqual({
      title: "check 14:300 ticket review",
      dueAt: localDeadline("2026-12-24", "14:30"),
    });
  });
});

describe("quickDateChoices", () => {
  it("computes relative dates from the provided clock", () => {
    expect(quickDateChoices(new Date(2026, 11, 31, 23, 59))).toEqual({
      today: "2026-12-31",
      tomorrow: "2027-01-01",
      friday: "2027-01-01",
      fridayShort: "1/1",
      nextMonday: "2027-01-04",
    });
    expect(quickDateChoices(new Date(2027, 0, 1, 0, 1))).toEqual({
      today: "2027-01-01",
      tomorrow: "2027-01-02",
      friday: "2027-01-08",
      fridayShort: "1/8",
      nextMonday: "2027-01-04",
    });
  });
});
