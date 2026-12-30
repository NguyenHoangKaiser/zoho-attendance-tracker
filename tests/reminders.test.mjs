import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_REMINDERS,
  isQuietTime,
  mergeReminders,
  nextCheckinReminder,
} from "../utils/reminders.ts";

test("quiet hours handle overnight and same-day boundaries", () => {
  assert.equal(isQuietTime(new Date(2026, 11, 30, 22), DEFAULT_REMINDERS), true);
  assert.equal(isQuietTime(new Date(2026, 11, 31, 6, 59), DEFAULT_REMINDERS), true);
  assert.equal(isQuietTime(new Date(2026, 11, 31, 7), DEFAULT_REMINDERS), false);
  const sameDay = mergeReminders({ quietStart: "12:00", quietEnd: "14:00" });
  assert.equal(isQuietTime(new Date(2026, 11, 30, 13), sameDay), true);
  assert.equal(isQuietTime(new Date(2026, 11, 30, 14), sameDay), false);
  assert.equal(
    isQuietTime(new Date(), mergeReminders({ quietStart: "09:00", quietEnd: "09:00" })),
    false,
  );
});

test("check-in reminders are opt-in and advance to the next configured day", () => {
  const friday = new Date(2026, 11, 25, 10);
  assert.equal(nextCheckinReminder(friday, DEFAULT_REMINDERS), null);
  const settings = mergeReminders({ checkinEnabled: true });
  assert.deepEqual(nextCheckinReminder(friday, settings), new Date(2026, 11, 28, 9, 30));
  assert.equal(
    nextCheckinReminder(friday, mergeReminders({ checkinEnabled: true, checkinDays: [] })),
    null,
  );
  assert.equal(mergeReminders({ checkoutLeadMinutes: -1 }).checkoutLeadMinutes, 15);
});
