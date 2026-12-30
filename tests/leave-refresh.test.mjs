import assert from "node:assert/strict";
import test from "node:test";
import { assertLeaveRefreshResponse } from "../utils/leave-refresh.ts";

test("leave refresh surfaces background errors and missing responses", () => {
  assert.doesNotThrow(() => assertLeaveRefreshResponse({ ok: true }));
  assert.throws(
    () => assertLeaveRefreshResponse({ ok: false, message: "Zoho returned HTTP 403" }),
    /Zoho returned HTTP 403/,
  );
  for (const response of [undefined, null, {}, { ok: false }, { ok: "true" }]) {
    assert.throws(() => assertLeaveRefreshResponse(response), /did not return a valid response/);
  }
});
