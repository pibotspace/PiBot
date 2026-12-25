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
// Specific compound nouns beginning with "半" that must not be split off as ":30".
const ZH_HALF_COMPOUND = "导体|小时|决赛|成品|透明|年度|年报|天假";
// Suffixes after "分" that indicate the start of a Chinese word/duration rather than clock minutes.
const ZH_MIN_CHAR = "分(?!钟|享|析|组(?!织)|配|类|支(?!付|持)|别(?!忘))";
// Duration/count units proving immediately attached digits belong to the title, not clock minutes.
// Narrow exclusions (e.g. 页(?!面), 名(?!单)) avoid blocking real titles like "3点30页面评审".
const ZH_ATTACHED_UNIT =
  "分钟|秒|小时|个人|个|位(?!置)|名(?!单)|人(?!事|力|员|工)|楼|层|号|件|次|份|条|页(?!面)|公里|米|岁|元(?!旦)|块|折|km\\b";

// Shared minute alternatives reused across daypart and bare Chinese time patterns.
const ZH_EXPLICIT_MINUTES = [
  `(?<explicitMin>\\d+)(?:${ZH_MIN_CHAR}|\\s+分(?=\\s|$))`,
  `\\s+(?<spacedMin>\\d+)\\s*${ZH_MIN_CHAR}`,
  `(?<bareMin>\\d{2})(?!\\d)(?=\\s|$)(?!\\s*分钟)`,
  `(?<bareSingleMin>\\d)(?!\\d)(?=\\s|$)(?!\\s*(?:分钟|个人(?=开会|参加|一起|来|到|去)))`,
].join("|");

// Shared named-capture time body following a Chinese daypart.
const ZH_DAYPART_TIME_BODY = [
  "(?<hour>\\d{1,2})",
  "(?:",
  "\\s*[点时](?:",
  "钟",
  `|${ZH_EXPLICIT_MINUTES}`,
  `|(?<titleMin>\\d{2,})(?!\\d|\\s*(?:${ZH_ATTACHED_UNIT}|[点时:]))`,
  `|(?<half>半)(?!${ZH_HALF_COMPOUND})`,
  ")?",
  "|:(?<colonMin>\\d{2,})(?![:\\d])",
  ")",
  "(?:之前|前(?=\\s|$))?",
].join("");

const ZH_RELATIVE_WITH_DAYPART_RE = new RegExp(
  `(?:^|\\s)(?<rel>今天|明天|后天)(?<sep>\\s*)(?<daypart>${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_WEEK_WITH_DAYPART_RE = new RegExp(
  `(?:^|\\s)(?<next>下)?(?:周|星期)(?<weekday>[日天一二三四五六])(?<sep>\\s*)(?<daypart>${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_CONTRACTED_TIME_RE = new RegExp(
  `(?:^|\\s)(?<day>今|明)(?<part>早|晚)\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_STANDALONE_DAYPART_TIME_RE = new RegExp(
  `(?:^|\\s)(?<daypart>${ZH_DAYPART})\\s*${ZH_DAYPART_TIME_BODY}`,
  "u",
);
const ZH_BARE_TIME_RE = new RegExp(
  `(?:^|\\s)(?<hour>\\d{1,2})\\s*[点时](?:钟|${ZH_EXPLICIT_MINUTES}|(?<half>半))?(?:之前|前(?=\\s|$))?(?=\\s|$)`,
  "u",
);

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Removes only the matched span at `match.index` so earlier identical prefixes stay intact. */
function removeMatch(text: string, match: RegExpMatchArray): string {
  if (match.index === undefined) return text;
  return `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`;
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

function parseZhTimeGroups(
  groups: Readonly<Record<string, string | undefined>> | undefined,
  daypart?: string,
): { timeStr: string; rolloverNextDay: boolean } | null {
  if (!groups?.hour) return null;
  if (groups.colonMin && groups.colonMin.length !== 2) return null;
  const rawHour = Number(groups.hour);
  const minuteText =
    groups.colonMin ??
    groups.explicitMin ??
    groups.spacedMin ??
    groups.bareMin ??
    groups.bareSingleMin ??
    groups.titleMin;
  const minute = groups.half ? 30 : Number(minuteText ?? 0);
  const resolved = daypart
    ? resolveZhDaypartHour(daypart, rawHour)
    : { hour: rawHour, rolloverNextDay: false };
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
  // invalid times ("明天下午25点", "明晚8点75分", "明天下午3点75开会") never become partial
  // deadlines or fall through to bare-hour parsing.
  const zhRelativeDaypart = rest.match(ZH_RELATIVE_WITH_DAYPART_RE);
  if (zhRelativeDaypart?.groups?.rel && zhRelativeDaypart.groups.daypart) {
    const parsedTime = parseZhTimeGroups(
      zhRelativeDaypart.groups,
      zhRelativeDaypart.groups.daypart,
    );
    if (parsedTime) {
      const rel = zhRelativeDaypart.groups.rel;
      const offset = rel === "今天" ? 0 : rel === "明天" ? 1 : 2;
      dateStr = dayKey(shiftDay(today, offset));
      timeStr = parsedTime.timeStr;
      rolloverNextDay = parsedTime.rolloverNextDay;
      rest = removeMatch(rest, zhRelativeDaypart);
    } else if (zhRelativeDaypart.groups.sep === "") {
      return { title: original, dueAt: null };
    }
  }

  if (!dateStr) {
    const zhWeekDaypart = rest.match(ZH_WEEK_WITH_DAYPART_RE);
    if (zhWeekDaypart?.groups?.weekday && zhWeekDaypart.groups.daypart) {
      const target = ZH_WEEKDAYS[zhWeekDaypart.groups.weekday];
      const parsedTime = parseZhTimeGroups(zhWeekDaypart.groups, zhWeekDaypart.groups.daypart);
      if (target !== undefined && parsedTime) {
        dateStr = dayKey(nextWeekdayDate(today, target, Boolean(zhWeekDaypart.groups.next)));
        timeStr = parsedTime.timeStr;
        rolloverNextDay = parsedTime.rolloverNextDay;
        rest = removeMatch(rest, zhWeekDaypart);
      } else if (zhWeekDaypart.groups.sep === "") {
        return { title: original, dueAt: null };
      }
    }
  }

  if (!dateStr) {
    const zhContracted = rest.match(ZH_CONTRACTED_TIME_RE);
    if (zhContracted?.groups?.day && zhContracted.groups.part) {
      const daypart = zhContracted.groups.part === "早" ? "上午" : "晚上";
      const parsedTime = parseZhTimeGroups(zhContracted.groups, daypart);
      if (parsedTime) {
        const offset = zhContracted.groups.day === "今" ? 0 : 1;
        dateStr = dayKey(shiftDay(today, offset));
        timeStr = parsedTime.timeStr;
        rolloverNextDay = parsedTime.rolloverNextDay;
        rest = removeMatch(rest, zhContracted);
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
      rest = removeMatch(rest, zhRelative);
    } else {
      const zhWeek = rest.match(
        /(?:^|\s)(下)?(?:周|星期)([日天一二三四五六])(?:前|之前)?(?=\s|$|\d)/u,
      );
      if (zhWeek?.[2]) {
        const target = ZH_WEEKDAYS[zhWeek[2]];
        if (target !== undefined) {
          dateStr = dayKey(nextWeekdayDate(today, target, Boolean(zhWeek[1])));
          rest = removeMatch(rest, zhWeek);
        }
      } else {
        const enRelative = rest.match(/\b(today|tomorrow)\b/iu);
        if (enRelative?.[1]) {
          const offset = enRelative[1].toLowerCase() === "today" ? 0 : 1;
          dateStr = dayKey(shiftDay(today, offset));
          rest = removeMatch(rest, enRelative);
        } else {
          const enWeek = rest.match(
            /\b(next\s+)?(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/iu,
          );
          if (enWeek?.[2]) {
            const target = EN_WEEKDAYS[enWeek[2].toLowerCase()];
            if (target !== undefined) {
              dateStr = dayKey(nextWeekdayDate(today, target, Boolean(enWeek[1])));
              rest = removeMatch(rest, enWeek);
            }
          }
        }
      }
    }
  }

  // Extract optional standalone time phrase when not already parsed with the date.
  if (!timeStr) {
    const zhDaypartTime = rest.match(ZH_STANDALONE_DAYPART_TIME_RE);
    if (zhDaypartTime?.groups?.daypart) {
      const parsedDaypart = parseZhTimeGroups(zhDaypartTime.groups, zhDaypartTime.groups.daypart);
      if (parsedDaypart) {
        timeStr = parsedDaypart.timeStr;
        rolloverNextDay = parsedDaypart.rolloverNextDay;
        rest = removeMatch(rest, zhDaypartTime);
      }
    } else {
      const zhBareTime = rest.match(ZH_BARE_TIME_RE);
      const parsedBare = zhBareTime ? parseZhTimeGroups(zhBareTime.groups) : null;
      if (zhBareTime && parsedBare) {
        timeStr = parsedBare.timeStr;
        rest = removeMatch(rest, zhBareTime);
      } else if (!zhBareTime) {
        const enTime = rest.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/iu);
        if (enTime?.[1]) {
          let hour = Number(enTime[1]);
          const minute = Number(enTime[2] ?? 0);
          const meridiem = enTime[3]?.toLowerCase();
          if (meridiem === "pm" && hour >= 1 && hour < 12) hour += 12;
          if (meridiem === "am" && hour === 12) hour = 0;
          if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
            timeStr = `${pad2(hour)}:${pad2(minute)}`;
            rest = removeMatch(rest, enTime);
          }
        } else {
          const clock = rest.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/u);
          if (clock?.[1] && clock[2]) {
            timeStr = `${pad2(Number(clock[1]))}:${clock[2]}`;
            rest = removeMatch(rest, clock);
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
