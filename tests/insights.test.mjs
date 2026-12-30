import assert from "node:assert/strict";
import test from "node:test";
import { comparableCycleEnd, quotaRemaining, weeklyTotals } from "../utils/insights.ts";
import { formatLocalDate } from "../utils/policy.ts";

test("weekly chart groups partial calendar weeks without counting missing hours", () => {
  assert.deepEqual(
    weeklyTotals([
      { orgdate: "2026-12-26", tsecs: 3600 },
      { orgdate: "2026-12-27" },
      { orgdate: "2026-12-28", tsecs: 7200 },
      { orgdate: "2026-12-29", tsecs: 0 },
    ]),
    [
      { start: "2026-12-26", end: "2026-12-27", seconds: 3600, hasData: true },
      { start: "2026-12-28", end: "2026-12-29", seconds: 7200, hasData: true },
    ],
  );
});

test("quota forecast distinguishes remaining and excess", () => {
  assert.deepEqual(quotaRemaining(2, 5), { remaining: 3, over: 0 });
  assert.deepEqual(quotaRemaining(5, 5), { remaining: 0, over: 0 });
  assert.deepEqual(quotaRemaining(7, 5), { remaining: 0, over: 2 });
});

test("comparison uses the same elapsed calendar days and caps at the previous cycle end", () => {
  assert.equal(
    formatLocalDate(
      comparableCycleEnd(
        new Date(2027, 0, 21),
        new Date(2027, 0, 31),
        new Date(2026, 11, 21),
        new Date(2027, 0, 20),
      ),
    ),
    "2026-12-31",
  );
  assert.equal(
    formatLocalDate(
      comparableCycleEnd(
        new Date(2027, 2, 1),
        new Date(2027, 2, 31),
        new Date(2027, 1, 1),
        new Date(2027, 1, 28),
      ),
    ),
    "2027-02-28",
  );
});
