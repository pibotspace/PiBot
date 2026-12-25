import { localDeadline } from "@pibot/client-core";
import { dayDate, dayKey, shiftDay } from "./personal-todo-calendar-date.ts";

export interface ParsedQuickTodo {
  title: string;
  dueAt: string | null;
}

const ZH_WEEKDAYS: Readonly<Record<string, number>> = {
  日: 0,
  天: 0,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
};

const EN_WEEKDAYS: Readonly<Record<string, number>> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function nextWeekdayDate(now: Date, targetDay: number, forceNextWeek: boolean): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const current = today.getDay();
  let diff = (targetDay - current + 7) % 7;
  if (diff === 0) diff = 7;
  if (forceNextWeek) {
    // Next week's Monday..Sunday starts after the coming Sunday.
    const daysUntilNextMonday = (1 - current + 7) % 7 || 7;
    const mondayOffset = targetDay === 0 ? 6 : targetDay - 1;
    diff = daysUntilNextMonday + mondayOffset;
  }
  return shiftDay(today, diff);
}

/** Quick-pick date options used by the inline to-do editor ("今天 / 明天 / 周五 / 下周一"). */
export function quickDateChoices(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const tomorrow = shiftDay(today, 1);
  const friday = nextWeekdayDate(today, 5, false);
  const nextMonday = nextWeekdayDate(today, 1, true);
  return {
    today: dayKey(today),
    tomorrow: dayKey(tomorrow),
    friday: dayKey(friday),
    fridayShort: `${friday.getMonth() + 1}/${friday.getDate()}`,
    nextMonday: dayKey(nextMonday),
  };
}

const ZH_DAYPART = "(?:凌晨|早上|早晨|上午|中午|下午|傍晚|晚上)";
// Excludes common Chinese compound words beginning with "半" (e.g. 半导体, 半小时) while allowing
// natural attached phrases like "明天下午3点半开会" and "明天下午3点半之前 交稿".
const ZH_HALF = "(半)(?!导体|小时|年|天|程|场|决赛|成品|透明|自动|数|价|路|夜)";
// Chinese time body following a daypart. Capture groups (1-indexed within body):
// 1: hour
// 2: attached minutes with explicit 分 (never 分钟), e.g. "3点30分"
// 3: spaced minutes with explicit 分 (never 分钟), e.g. "3 点 30 分" (never "3 点 5 分钟汇报")
// 4: attached bare minutes before whitespace/end (never before 分钟), e.g. "3点30 开会"
// 5: attached two-digit minutes before a CJK title (not durations/counts), e.g. "3点30开会"
// 6: "半" (excluding compounds like "半导体")
// 7: colon minutes, e.g. ":30" (validated <= 59 so ":70" is rejected cleanly)
const ZH_DAYPART_TIME_BODY = `(\\d{1,2})(?:\\s*[点时](?:钟|(\\d+)\\s*分(?!钟)|\\s+(\\d+)\\s*分(?!钟)|(\\d+)(?=\\s|$)(?!\\s*分钟)|([0-5]\\d)(?!\\d|\\s*(?:分钟|个人|个|人|次|份|项|条|页|天|周|月|年|元|块|折|点|时|分|:))|${ZH_HALF})?(?![点时分:])|:(\\d{2})(?![:\\d]))(?:(?:前|之前)(?=\\s|$))?`;

const ZH_RELATIVE_WITH_DAYPART_RE = new RegExp(
  `(?:^|\\s)(今天|明天|后天)(\\s*)(${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_WEEK_WITH_DAYPART_RE = new RegExp(
  `(?:^|\\s)(下)?(?:周|星期)([日天一二三四五六])(\\s*)(${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_CONTRACTED_TIME_RE = new RegExp(`(?:^|\\s)(今|明)(早|晚)\\s*${ZH_DAYPART_TIME_BODY}`, "u");
const ZH_STANDALONE_DAYPART_TIME_RE = new RegExp(
  `(?:^|\\s)(${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function resolveZhDaypartHour(
  daypart: string,
  rawHour: number,
): { hour: number; rolloverNextDay: boolean } {
  if (daypart === "凌晨") {
    return { hour: rawHour === 12 ? 0 : rawHour, rolloverNextDay: false };
  }
  if (daypart === "中午") {
    const hour = rawHour >= 1 && rawHour <= 3 ? rawHour + 12 : rawHour;
    return { hour, rolloverNextDay: false };
  }
  if (daypart === "下午" || daypart === "傍晚") {
    const hour = rawHour >= 1 && rawHour < 12 ? rawHour + 12 : rawHour;
    return { hour, rolloverNextDay: false };
  }
  if (daypart === "晚上") {
    if (rawHour === 12) return { hour: 0, rolloverNextDay: true };
    const hour = rawHour >= 1 && rawHour < 12 ? rawHour + 12 : rawHour;
    return { hour, rolloverNextDay: false };
  }
  // 上午 / 早上 / 早晨: keep 0..12 as written (e.g. 上午 12 点 -> 12:00).
  return { hour: rawHour, rolloverNextDay: false };
}

function parseZhDaypartTimeGroups(
  daypart: string,
  groups: readonly (string | undefined)[],
): { timeStr: string; rolloverNextDay: boolean } | null {
  const [hourText, attachedMin, spacedMin, bareMin, titleMin, halfText, colonMin] = groups;
  if (!hourText) return null;
  const rawHour = Number(hourText);
  const minute = halfText
    ? 30
    : Number(colonMin ?? attachedMin ?? spacedMin ?? bareMin ?? titleMin ?? 0);
  const resolved = resolveZhDaypartHour(daypart, rawHour);
  if (resolved.hour < 0 || resolved.hour > 23 || minute < 0 || minute > 59) return null;
  return {
    timeStr: `${pad2(resolved.hour)}:${pad2(minute)}`,
    rolloverNextDay: resolved.rolloverNextDay,
  };
}

/**
 * Parses a quick-add to-do line for common Chinese/English date and time phrases ("明天 10 点",
 * "明天下午 3 点", "周五前", "tomorrow 3pm", "next Monday") without stripping the entire title if
 * no extra words remain.
 */
export function parseQuickTodo(raw: string, now = new Date()): ParsedQuickTodo {
  const original = raw.trim();
  if (!original) return { title: "", dueAt: null };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let dateStr: string | null = null;
  let timeStr: string | null = null;
  let rolloverNextDay = false;
  let rest = original;

  // Validate attached Chinese date + daypart + time atomically before removing anything, so
  // invalid times ("明天下午25点", "明晚8点75分", "明天下午 3 点 75 分开会") never become partial
  // deadlines or fall through to bare-hour parsing.
  const zhRelativeDaypart = rest.match(ZH_RELATIVE_WITH_DAYPART_RE);
  if (zhRelativeDaypart?.[1] && zhRelativeDaypart[3]) {
    const parsedTime = parseZhDaypartTimeGroups(zhRelativeDaypart[3], zhRelativeDaypart.slice(4));
    if (parsedTime) {
      const offset = zhRelativeDaypart[1] === "今天" ? 0 : zhRelativeDaypart[1] === "明天" ? 1 : 2;
      dateStr = dayKey(shiftDay(today, offset));
      timeStr = parsedTime.timeStr;
      rolloverNextDay = parsedTime.rolloverNextDay;
      rest = rest.replace(zhRelativeDaypart[0], " ");
    } else if (zhRelativeDaypart[2] === "") {
      return { title: original, dueAt: null };
    }
  }

  if (!dateStr) {
    const zhWeekDaypart = rest.match(ZH_WEEK_WITH_DAYPART_RE);
    if (zhWeekDaypart?.[2] && zhWeekDaypart[4]) {
      const target = ZH_WEEKDAYS[zhWeekDaypart[2]];
      const parsedTime = parseZhDaypartTimeGroups(zhWeekDaypart[4], zhWeekDaypart.slice(5));
      if (target !== undefined && parsedTime) {
        dateStr = dayKey(nextWeekdayDate(today, target, Boolean(zhWeekDaypart[1])));
        timeStr = parsedTime.timeStr;
        rolloverNextDay = parsedTime.rolloverNextDay;
        rest = rest.replace(zhWeekDaypart[0], " ");
      } else if (zhWeekDaypart[3] === "") {
        return { title: original, dueAt: null };
      }
    }
  }

  if (!dateStr) {
    const zhContracted = rest.match(ZH_CONTRACTED_TIME_RE);
    if (zhContracted?.[1] && zhContracted[2]) {
      const daypart = zhContracted[2] === "早" ? "上午" : "晚上";
      const parsedTime = parseZhDaypartTimeGroups(daypart, zhContracted.slice(3));
      if (parsedTime) {
        const offset = zhContracted[1] === "今" ? 0 : 1;
        dateStr = dayKey(shiftDay(today, offset));
        timeStr = parsedTime.timeStr;
        rolloverNextDay = parsedTime.rolloverNextDay;
        rest = rest.replace(zhContracted[0], " ");
      } else {
        return { title: original, dueAt: null };
      }
    }
  }

  // Extract standalone date phrase (Chinese or English) when no atomic date+daypart+time matched.
  if (!dateStr) {
    const zhRelative = rest.match(/(?:^|\s)(今天|明天|后天)(?:前|之前)?(?=\s|$|\d)/u);
    if (zhRelative?.[1]) {
      const offset = zhRelative[1] === "今天" ? 0 : zhRelative[1] === "明天" ? 1 : 2;
      dateStr = dayKey(shiftDay(today, offset));
      rest = rest.replace(zhRelative[0], " ");
    } else {
      const zhWeek = rest.match(
        /(?:^|\s)(下)?(?:周|星期)([日天一二三四五六])(?:前|之前)?(?=\s|$|\d)/u,
      );
      if (zhWeek?.[2]) {
        const target = ZH_WEEKDAYS[zhWeek[2]];
        if (target !== undefined) {
          dateStr = dayKey(nextWeekdayDate(today, target, Boolean(zhWeek[1])));
          rest = rest.replace(zhWeek[0], " ");
        }
      } else {
        const enRelative = rest.match(/\b(today|tomorrow)\b/iu);
        if (enRelative?.[1]) {
          const offset = enRelative[1].toLowerCase() === "today" ? 0 : 1;
          dateStr = dayKey(shiftDay(today, offset));
          rest = rest.replace(enRelative[0], " ");
        } else {
          const enWeek = rest.match(
            /\b(next\s+)?(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/iu,
          );
          if (enWeek?.[2]) {
            const target = EN_WEEKDAYS[enWeek[2].toLowerCase()];
            if (target !== undefined) {
              dateStr = dayKey(nextWeekdayDate(today, target, Boolean(enWeek[1])));
              rest = rest.replace(enWeek[0], " ");
            }
          }
        }
      }
    }
  }

  // Extract optional standalone time phrase when not already parsed with the date.
  if (!timeStr) {
    const zhDaypartTime = rest.match(ZH_STANDALONE_DAYPART_TIME_RE);
    if (zhDaypartTime?.[1]) {
      const parsedDaypart = parseZhDaypartTimeGroups(zhDaypartTime[1], zhDaypartTime.slice(2));
      if (parsedDaypart) {
        timeStr = parsedDaypart.timeStr;
        rolloverNextDay = parsedDaypart.rolloverNextDay;
        rest = rest.replace(zhDaypartTime[0], " ");
      }
    } else {
      const zhBareTime = rest.match(
        /(?:^|\s)(\d{1,2})\s*[点时](?:钟|(\d+)\s*分(?!钟)|\s+(\d+)\s*分(?!钟)|(\d+)(?=\s|$)(?!\s*分钟)|半)?(?:(?:前|之前)(?=\s|$))?(?=\s|$)/u,
      );
      if (zhBareTime?.[1]) {
        const hour = Number(zhBareTime[1]);
        const minute = zhBareTime[0].includes("半")
          ? 30
          : Number(zhBareTime[2] ?? zhBareTime[3] ?? zhBareTime[4] ?? 0);
        if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
          timeStr = `${pad2(hour)}:${pad2(minute)}`;
          rest = rest.replace(zhBareTime[0], " ");
        }
      } else {
        const enTime = rest.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/iu);
        if (enTime?.[1]) {
          let hour = Number(enTime[1]);
          const minute = Number(enTime[2] ?? 0);
          const meridiem = enTime[3]?.toLowerCase();
          if (meridiem === "pm" && hour >= 1 && hour < 12) hour += 12;
          if (meridiem === "am" && hour === 12) hour = 0;
          if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
            timeStr = `${pad2(hour)}:${pad2(minute)}`;
            rest = rest.replace(enTime[0], " ");
          }
        } else {
          const clock = rest.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/u);
          if (clock?.[1] && clock[2]) {
            timeStr = `${pad2(Number(clock[1]))}:${clock[2]}`;
            rest = rest.replace(clock[0], " ");
          }
        }
      }
    }
  }

  if (!dateStr && timeStr) dateStr = dayKey(today);
  if (dateStr && rolloverNextDay) dateStr = dayKey(shiftDay(dayDate(dateStr), 1));
  const cleaned = rest.replace(/\s+/gu, " ").trim();
  const title = cleaned || original;
  const dueAt = dateStr ? (timeStr ? localDeadline(dateStr, timeStr) : dateStr) : null;
  return { title, dueAt };
}
