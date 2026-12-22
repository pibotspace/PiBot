import { describe, expect, it } from "vitest";
import { CronInputError, latestCron, nextCron, validateCron } from "./cron.ts";

const NOW = Date.parse("2026-12-09T12:00:00.000Z");
const FIVE_MINUTES = 5 * 60_000;

async function expectCronError(
  expr: string,
  timezone: string,
  code: "invalid_cron" | "cron_too_frequent" | "invalid_timezone",
  now = NOW,
) {
  let caught: unknown;
  try {
    await validateCron(expr, timezone, FIVE_MINUTES, AbortSignal.timeout(5_000), now);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(CronInputError);
  expect((caught as Error).message).toBe(code);
}

describe("validateCron", () => {
  it("rejects impossible multi-month day-of-month expressions with CronInputError", async () => {
    for (const [expr, timezone] of [
      ["0 9 31 4,6,9,11 *", "UTC"],
      ["0 9 31 4,6,9,11 *", "America/New_York"],
      ["0 9 31 2,4 *", "UTC"],
      ["0 9 31 2,4,6,9,11 *", "UTC"],
      ["0 9 31 4-6/2 *", "UTC"],
      ["0,59 0,23 31 4,6 *", "UTC"],
      ["0,2 9 31 4,6 *", "UTC"],
      ["0 9 30 2 *", "UTC"],
    ] as const) {
      await expectCronError(expr, timezone, "invalid_cron");
    }
  });

  it("accepts multi-month expressions that match at least one calendar day or weekday", async () => {
    expect(
      await validateCron("0 9 30 2,4 *", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2027-04-30T09:00:00.000Z"));
    expect(
      await validateCron("0 9 30,31 2,4 *", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2027-04-30T09:00:00.000Z"));
    expect(
      await validateCron("0 9 31 1,4 *", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2027-01-31T09:00:00.000Z"));
    expect(
      await validateCron("0 9 29 2 *", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2028-02-29T09:00:00.000Z"));
    expect(
      await validateCron(
        "0 9 29 2 *",
        "UTC",
        FIVE_MINUTES,
        AbortSignal.timeout(5_000),
        Date.parse("2096-03-01T00:00:00.000Z"),
      ),
    ).toBe(Date.parse("2104-02-29T09:00:00.000Z"));
    // Restricted day-of-week combines with day-of-month via OR in cron.
    expect(
      await validateCron("0 9 31 4,6,9,11 1", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2027-04-05T09:00:00.000Z"));
    expect(
      await validateCron("0 9 31 4,6 0-6", "UTC", FIVE_MINUTES, AbortSignal.timeout(5_000), NOW),
    ).toBe(Date.parse("2027-04-01T09:00:00.000Z"));
  });

  it("still enforces minimum spacing across midnight and DST transitions", async () => {
    await expectCronError("0,2 9 * * *", "UTC", "cron_too_frequent");
    await expectCronError("0,58 0,23 * * *", "UTC", "cron_too_frequent");
    await expectCronError("2,59 1,3 * * *", "America/New_York", "cron_too_frequent");
    await expectCronError("0 9 * * *", "Invalid/Zone", "invalid_timezone");

    // Non-consecutive weekdays never trigger the midnight gap.
    expect(
      await validateCron(
        "0,58 0,23 * * 1,3,5",
        "UTC",
        FIVE_MINUTES,
        AbortSignal.timeout(5_000),
        NOW,
      ),
    ).toBe(Date.parse("2026-12-09T23:00:00.000Z"));
  });

  it("validates and schedules across Australia/Lord_Howe 30-minute fall-back (#84)", async () => {
    const expected = Date.parse("2027-04-03T15:45:00.000Z"); // 2027-04-04 02:15+10:30
    for (const time of ["10:00", "13:59", "14:29", "14:30", "15:01"]) {
      const now = Date.parse(`2027-04-03T${time}:00.000Z`);
      expect(
        await validateCron(
          "15 2 * * *",
          "Australia/Lord_Howe",
          FIVE_MINUTES,
          AbortSignal.timeout(5_000),
          now,
        ),
      ).toBe(expected);
      expect(nextCron("15 2 * * *", "Australia/Lord_Howe", now)).toBe(expected);
    }

    // Even months ahead, a cron landing on the Lord Howe fall-back day must not hit loop limit.
    expect(
      await validateCron(
        "15 2 4 4 *",
        "Australia/Lord_Howe",
        FIVE_MINUTES,
        AbortSignal.timeout(5_000),
        Date.parse("2026-12-20T00:00:00.000Z"),
      ),
    ).toBe(expected);

    // Impossible dates in Lord Howe still fail cleanly with invalid_cron.
    await expectCronError("0 9 31 4,6,9,11 *", "Australia/Lord_Howe", "invalid_cron");

    // Daily 01:45 falls inside the 30-minute fold (01:30–02:00) and should fire once.
    const foldTicks: number[] = [];
    const start = Date.parse("2027-04-03T13:55:00.000Z");
    const end = Date.parse("2027-04-03T16:00:00.000Z");
    for (let t = start; t < end; t += 60_000) {
      const hit = await latestCron(
        "45 1 * * *",
        "Australia/Lord_Howe",
        t,
        t + 60_000,
        AbortSignal.timeout(5_000),
      );
      if (hit !== null) foldTicks.push(hit);
    }
    expect(foldTicks).toEqual([Date.parse("2027-04-03T14:45:00.000Z")]);

    // A poll window ending before the transition bridge (e.g. the day before Lord Howe fall-back)
    // must still detect due runs instead of collapsing into an empty sequence.
    const dayBeforeFrom = Date.parse("2027-04-02T21:59:00.000Z"); // 2027-04-03 08:59+11:00
    const dayBeforeDue = dayBeforeFrom + 60_000; // 2027-04-03 09:00+11:00
    expect(nextCron("0 9 * * *", "Australia/Lord_Howe", dayBeforeFrom)).toBe(dayBeforeDue);
    expect(
      await latestCron(
        "0 9 * * *",
        "Australia/Lord_Howe",
        dayBeforeFrom,
        dayBeforeDue,
        AbortSignal.timeout(5_000),
      ),
    ).toBe(dayBeforeDue);

    // Hourly and every-15-minute crons continue across the 30-minute fall-back without error.
    expect(
      nextCron("0 * * * *", "Australia/Lord_Howe", Date.parse("2027-04-03T14:00:00.000Z")),
    ).toBe(Date.parse("2027-04-03T15:30:00.000Z"));
    expect(
      nextCron("*/15 * * * *", "Australia/Lord_Howe", Date.parse("2027-04-03T14:45:00.000Z")),
    ).toBe(Date.parse("2027-04-03T15:00:00.000Z"));
    expect(
      nextCron("*/15 * * * *", "Australia/Lord_Howe", Date.parse("2027-04-03T15:00:00.000Z")),
    ).toBe(Date.parse("2027-04-03T15:15:00.000Z"));
  });

  it("matches single-scan and minute-polling results across New York DST transitions (#82)", async () => {
    for (const [day, expr, startTime, endTime, expectedIso] of [
      ["2026-11-01", "30 1 * * *", "05:29", "06:31", "2026-11-01T05:30:00.000Z"],
      ["2026-03-08", "30 2 * * *", "06:55", "07:31", "2026-03-08T07:30:00.000Z"],
    ] as const) {
      const start = Date.parse(`${day}T${startTime}:00.000Z`);
      const end = Date.parse(`${day}T${endTime}:00.000Z`);
      const single = await latestCron(
        expr,
        "America/New_York",
        start,
        end,
        AbortSignal.timeout(5_000),
      );
      const ticks: number[] = [];
      for (let t = start; t < end; t += 60_000) {
        const hit = await latestCron(
          expr,
          "America/New_York",
          t,
          t + 60_000,
          AbortSignal.timeout(5_000),
        );
        if (hit !== null) ticks.push(hit);
      }
      expect(single).toBe(Date.parse(expectedIso));
      expect(ticks).toEqual([Date.parse(expectedIso)]);
    }
  });

  it("does not re-fire daily 02:00 across Antarctica/Troll 2-hour fall-back (#82)", async () => {
    const zone = "Antarctica/Troll";

    // Repro: at 2026-10-25T00:00Z (02:00+02:00), Troll falls back 2 hours at 01:00Z
    // (03:00+02:00 -> 01:00+00:00). Daily 02:00 must not fire a second time at 02:00Z.
    const t = Date.parse("2026-10-25T00:00:00.000Z");
    const nextDay02 = Date.parse("2026-10-26T02:00:00.000Z");
    expect(nextCron("0 2 * * *", zone, t)).toBe(nextDay02);
    expect(await latestCron("0 2 * * *", zone, t, t + 7_200_000, AbortSignal.timeout(5_000))).toBe(
      null,
    );

    // Every point inside the fold still predicts the next day for daily 02:00.
    for (const iso of [
      "2026-10-25T00:00:00.000Z",
      "2026-10-25T00:30:00.000Z",
      "2026-10-25T01:00:00.000Z",
      "2026-10-25T01:59:00.000Z",
      "2026-10-25T02:00:00.000Z",
    ]) {
      expect(nextCron("0 2 * * *", zone, Date.parse(iso))).toBe(nextDay02);
    }
  });

  it.each([
    ["0 1 * * *", "2026-10-24T23:00:00.000Z"],
    ["30 1 * * *", "2026-10-24T23:30:00.000Z"],
    ["0 2 * * *", "2026-10-25T00:00:00.000Z"],
    ["0 3 * * *", "2026-10-25T03:00:00.000Z"],
  ] as const)(
    "fires daily %s once across Antarctica/Troll 2-hour fall-back (#82)",
    async (expr, expectedIso) => {
      const zone = "Antarctica/Troll";
      const fallStart = Date.parse("2026-10-24T22:00:00.000Z");
      const fallEnd = Date.parse("2026-10-25T04:00:00.000Z");
      const expected = Date.parse(expectedIso);
      expect(await latestCron(expr, zone, fallStart, fallEnd, AbortSignal.timeout(5_000))).toBe(
        expected,
      );
      const minuteTicks: number[] = [];
      const scheduleTicks: number[] = [];
      let lastScheduledAt = fallStart;
      for (let cur = fallStart; cur < fallEnd; cur += 60_000) {
        const hit = await latestCron(expr, zone, cur, cur + 60_000, AbortSignal.timeout(5_000));
        if (hit !== null) minuteTicks.push(hit);
        const schedHit = await latestCron(
          expr,
          zone,
          lastScheduledAt,
          cur + 60_000,
          AbortSignal.timeout(5_000),
        );
        if (schedHit !== null) {
          scheduleTicks.push(schedHit);
          lastScheduledAt = schedHit;
        }
      }
      expect(minuteTicks).toEqual([expected]);
      expect(scheduleTicks).toEqual([expected]);
    },
  );

  it("handles hourly, half-hourly, wide catch-up, and validation across Antarctica/Troll fall-back (#82)", async () => {
    const zone = "Antarctica/Troll";
    const fallStart = Date.parse("2026-10-24T22:00:00.000Z");
    const fallEnd = Date.parse("2026-10-25T04:00:00.000Z");

    // Hourly and half-hourly crons keep firing every real hour / 30 minutes across the 2-hour fold.
    const hourlyHits: number[] = [];
    for (let cur = fallStart; cur < fallEnd; cur += 60_000) {
      const hit = await latestCron(
        "0 * * * *",
        zone,
        cur,
        cur + 60_000,
        AbortSignal.timeout(5_000),
      );
      if (hit !== null) hourlyHits.push(hit);
    }
    expect(hourlyHits).toEqual([
      Date.parse("2026-10-24T23:00:00.000Z"),
      Date.parse("2026-10-25T00:00:00.000Z"),
      Date.parse("2026-10-25T01:00:00.000Z"),
      Date.parse("2026-10-25T02:00:00.000Z"),
      Date.parse("2026-10-25T03:00:00.000Z"),
      Date.parse("2026-10-25T04:00:00.000Z"),
    ]);
    expect(nextCron("*/30 * * * *", zone, Date.parse("2026-10-25T00:00:00.000Z"))).toBe(
      Date.parse("2026-10-25T00:30:00.000Z"),
    );
    expect(nextCron("*/30 * * * *", zone, Date.parse("2026-10-25T01:00:00.000Z"))).toBe(
      Date.parse("2026-10-25T01:30:00.000Z"),
    );

    // Wide catch-up scan across the month agrees with minute polling (returns 00:00Z, not 02:00Z).
    expect(
      await latestCron(
        "0 2 25 10 *",
        zone,
        Date.parse("2026-10-01T00:00:00.000Z"),
        Date.parse("2026-11-30T00:00:00.000Z"),
        AbortSignal.timeout(5_000),
      ),
    ).toBe(Date.parse("2026-10-25T00:00:00.000Z"));

    // Validation accepts hourly, half-hourly, and daily 02:00 ahead of the Troll transition.
    const beforeFall = Date.parse("2026-10-20T00:00:00.000Z");
    for (const expr of ["0 * * * *", "*/30 * * * *", "0 2 * * *"]) {
      await expect(
        validateCron(expr, zone, FIVE_MINUTES, AbortSignal.timeout(5_000), beforeFall),
      ).resolves.toBeTypeOf("number");
    }
  });

  it("handles Antarctica/Troll 2-hour spring-forward jump (#82)", async () => {
    const zone = "Antarctica/Troll";

    // Spring-forward 2-hour jump (2027-03-28 01:00+00:00 -> 03:00+02:00): single-scan and minute
    // polling agree and fire once for skipped local times.
    const springStart = Date.parse("2027-03-28T00:30:00.000Z");
    const springEnd = Date.parse("2027-03-28T02:00:00.000Z");
    for (const expr of ["0 1 * * *", "30 1 * * *", "0 2 * * *"]) {
      const single = await latestCron(
        expr,
        zone,
        springStart,
        springEnd,
        AbortSignal.timeout(5_000),
      );
      const ticks: number[] = [];
      for (let cur = springStart; cur < springEnd; cur += 60_000) {
        const hit = await latestCron(expr, zone, cur, cur + 60_000, AbortSignal.timeout(5_000));
        if (hit !== null) ticks.push(hit);
      }
      expect(single).not.toBeNull();
      expect(ticks).toEqual([single]);
    }
  });
});
