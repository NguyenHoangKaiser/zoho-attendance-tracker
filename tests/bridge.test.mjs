import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { build } from "vite";

test("leave bridge validates endpoints and preserves report identifier precision", async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      target: "esnext",
      lib: {
        entry: fileURLToPath(new URL("../entrypoints/zoho-bridge.content.ts", import.meta.url)),
        formats: ["iife"],
        name: "BridgeTest",
      },
    },
  });
  const output = Array.isArray(result) ? result[0].output : result.output;
  const code = output.find((item) => item.type === "chunk").code;
  let listener;
  const calls = [];
  const sandbox = {
    URL,
    URLSearchParams,
    defineContentScript: (config) => config.main(),
    browser: {
      runtime: {
        id: "extension-test",
        onMessage: {
          addListener: (fn) => {
            listener = fn;
          },
        },
      },
    },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return {
        ok: true,
        text: async () =>
          url.endsWith("AttendanceReportAction.zp")
            ? '{"weekDetails":{"eno":"123456789012345678","locationId":987654321012345678}}'
            : '{"status":"success","data":[],"report":[{"leavetypes":[]}]}',
      };
    },
  };
  vm.runInNewContext(code, sandbox);
  const send = (request, id = "extension-test") =>
    new Promise((resolve) => {
      const accepted = listener(request, { id }, resolve);
      if (!accepted) resolve(null);
    });
  const base = { type: "ZOHO_BRIDGE_FETCH", csrfToken: "test-token" };
  const report = await send({
    ...base,
    kind: "report",
    url: "https://people.zoho.com/test/AttendanceReportAction.zp",
  });
  assert.equal(report.ok, true);
  assert.equal(report.data.employee, "123456789012345678");
  assert.equal(report.data.location, "987654321012345678");
  assert.equal(new URLSearchParams(calls[0].options.body).get("mode"), "getMonthReportForUser");
  const invalid = await send({
    ...base,
    kind: "leave",
    url: "https://people.zoho.com/test/AttendanceViewAction.zp",
    employee: "123",
    location: "456",
  });
  assert.equal(invalid.code, "INVALID_REQUEST");
  assert.equal(
    await send(
      { ...base, kind: "report", url: "https://people.zoho.com/test/AttendanceReportAction.zp" },
      "other",
    ),
    null,
  );
  assert.equal(calls.length, 1);
  const leave = await send({
    ...base,
    kind: "leave",
    url: "https://people.zoho.com/test/leave_view_actions.zp",
    employee: report.data.employee,
    location: report.data.location,
  });
  assert.equal(leave.ok, true);
  const body = new URLSearchParams(calls[1].options.body);
  assert.equal(body.get("key"), "newlist_view");
  assert.equal(body.get("employee"), "123456789012345678");
  assert.equal(body.get("location"), "987654321012345678");
  assert.equal(calls[1].options.credentials, "include");
});
