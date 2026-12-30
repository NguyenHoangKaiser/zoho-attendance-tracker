import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_POLICY, formatLocalDate, getPayrollCycleAtOffset } from "../utils/policy.ts";

test("previous cycle navigation does not skip months on the 31st", () => {
  const today = new Date(2027, 0, 31, 12);
  const current = getPayrollCycleAtOffset(today, DEFAULT_POLICY, 0);
  const previous = getPayrollCycleAtOffset(today, DEFAULT_POLICY, 1);
  assert.equal(formatLocalDate(current.start), "2027-01-21");
  assert.equal(formatLocalDate(previous.start), "2026-12-21");
  assert.equal(formatLocalDate(previous.end), "2027-01-20");
});
