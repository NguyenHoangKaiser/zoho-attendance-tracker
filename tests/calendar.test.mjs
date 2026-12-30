import assert from "node:assert/strict";
import test from "node:test";
import { getCalendarStatus, recordedSeconds, summarizeCalendar } from "../utils/calendar.ts";
import { DEFAULT_POLICY } from "../utils/policy.ts";

test("calendar summary counts available recorded hours and requests", () => {
  const summary = summarizeCalendar([
    { tsecs: 8 * 3600 },
    { tsecs: 6.5 * 3600, approvalInfo: [{ id: 1 }] },
    { tsecs: 0 },
    { tsecs: -1, approvalInfo: "request" },
    { tsecs: Number.NaN },
  ]);
  assert.deepEqual(summary, {
    recordedDays: 2,
    totalSeconds: 14.5 * 3600,
    hoursAvailable: true,
    requests: 2,
  });
  assert.equal(summarizeCalendar([]).hoursAvailable, false);
  assert.equal(recordedSeconds(undefined), null);
});

test("calendar status preserves leave and request precedence and handles missing dates", () => {
  const status = (day, date = "2026-12-29") =>
    getCalendarStatus(day, date, "2026-12-30", DEFAULT_POLICY);
  assert.equal(status({ tsecs: 8 * 3600, leaveDaysTaken: 0.5, approvalInfo: "request" }), "leave");
  assert.equal(status({ tsecs: 8 * 3600, approvalInfo: "request" }), "request");
  assert.equal(status({ tsecs: 8 * 3600 }), "full");
  assert.equal(status({ tsecs: 6 * 3600 }), "short");
  assert.equal(status({ tsecs: 3600 }), "low");
  assert.equal(status(undefined), "no-record");
  assert.equal(status(undefined, "2026-12-31"), "future");
});
