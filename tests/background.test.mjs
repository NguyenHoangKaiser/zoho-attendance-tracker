import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { build } from "vite";

test("background fetches minimal leave data and handles opt-in reminders and quiet hours", async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      target: "esnext",
      lib: {
        entry: fileURLToPath(new URL("../entrypoints/background.ts", import.meta.url)),
        formats: ["iife"],
        name: "BackgroundTest",
      },
    },
  });
  const output = Array.isArray(result) ? result[0].output : result.output;
  const code = output.find((item) => item.type === "chunk").code;
  const event = () => {
    const listeners = [];
    return {
      listeners,
      addListener: (fn) => listeners.push(fn),
      removeListener: (fn) => {
        const index = listeners.indexOf(fn);
        if (index !== -1) listeners.splice(index, 1);
      },
    };
  };
  const storage = {
    csrfToken: "legacy-token",
    attendanceData: { legacy: true },
    leaveData: { legacy: true },
    leavePortalId: "old-portal",
    leaveLastSuccessAt: 1,
    leaveLastError: { message: "old error" },
    archivedMonths: { legacy: true },
    lastSuccessAt: 1,
    lastError: { message: "old error" },
    gateState: { legacy: true },
    policy: { cycleStartDay: 15 },
  };
  const sessionStorage = {};
  const notifications = [];
  const bridgeRequests = [];
  const bridgeTabIds = [];
  const createdTabs = [];
  const removedTabs = [];
  let openTabs = [{ id: 1 }];
  let invalidLeave = false;
  let failReport = false;
  let csrfCookiePresent = true;
  let completeDuringGet = false;
  let reportBlock = null;
  let now = new Date(2026, 11, 30, 17, 0).getTime();
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const area = (data) => ({
    get: async (keys) =>
      Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, data[key]])),
    set: async (values) => {
      Object.assign(data, values);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key];
    },
  });
  const browser = {
    storage: {
      local: area(storage),
      session: area(sessionStorage),
      onChanged: event(),
    },
    runtime: { id: "extension-test", onInstalled: event(), onStartup: event(), onMessage: event() },
    alarms: { get: async () => null, create: () => {}, clear: async () => true, onAlarm: event() },
    notifications: {
      create: async (id, value) => {
        notifications.push({ id, value });
      },
      clear: async () => {},
      onButtonClicked: event(),
    },
    cookies: {
      getAll: async () => (csrfCookiePresent ? [{ value: "test-token" }] : []),
      onChanged: event(),
    },
    tabs: {
      query: async () => openTabs,
      create: async (options) => {
        const tab = { id: 100 + createdTabs.length, ...options };
        createdTabs.push(tab);
        return tab;
      },
      get: async (id) => {
        if (completeDuringGet) {
          for (const listener of [...browser.tabs.onUpdated.listeners])
            listener(id, { status: "complete" }, { id, url: "about:blank" });
          return { status: "loading" };
        }
        return { status: "complete" };
      },
      remove: async (id) => {
        removedTabs.push(id);
      },
      sendMessage: async (id, request) => {
        bridgeTabIds.push(id);
        bridgeRequests.push(request);
        if (request.kind === "attendance") {
          const date = new Date(now);
          date.setMonth(date.getMonth() - request.monthsAgo, 1);
          const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
          return { ok: true, data: { dayList: { [day]: { orgdate: day, tsecs: 0 } } } };
        }
        if (request.kind === "report") {
          if (reportBlock) await reportBlock;
          if (failReport) return { ok: false, message: "Report failed" };
          return { ok: true, data: { employee: "123", location: "456" } };
        }
        if (request.kind === "leave" && invalidLeave) return { ok: true, data: {} };
        if (request.kind === "leave")
          return {
            ok: true,
            data: {
              status: "success",
              report: [
                {
                  leavetypes: [
                    {
                      name: "Annual",
                      available: 4,
                      used: 2,
                      leavetypeUnit: "Day",
                      displayBalance: true,
                    },
                  ],
                },
              ],
              data: [
                {
                  isLeave: true,
                  fromDate: "02-Jan-2027",
                  toDate: "02-Jan-2027",
                  leavetype: "Annual",
                  approvalStatusDisplay: "Approved",
                  reason: "private",
                },
              ],
            },
          };
        throw new Error("Unexpected bridge request");
      },
      onUpdated: event(),
      onRemoved: event(),
    },
    action: {
      setBadgeText: async () => {},
      setTitle: async () => {},
      setBadgeBackgroundColor: async () => {},
    },
  };
  const context = {
    browser,
    Date: Clock,
    URL,
    console,
    defineBackground: (fn) => fn(),
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(code, context);
  const waitFor = async (predicate) => {
    for (let i = 0; i < 100; i++) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error("Timed out waiting for background operation");
  };
  await waitFor(() => sessionStorage.lastError);
  assert.equal(storage.csrfToken, undefined);
  assert.equal(storage.attendanceData, undefined);
  assert.equal(storage.leaveData, undefined);
  assert.equal(storage.archivedMonths, undefined);
  assert.equal(storage.gateState, undefined);
  assert.equal(storage.leavePortalId, undefined);
  assert.equal(storage.leaveLastSuccessAt, undefined);
  assert.equal(storage.leaveLastError, undefined);
  assert.equal(storage.lastSuccessAt, undefined);
  assert.equal(storage.lastError, undefined);
  assert.equal(storage.policy.cycleStartDay, 15);
  assert.equal(storage.zohoSignedIn, true);
  const send = (message) =>
    new Promise((resolve) => {
      const accepted = browser.runtime.onMessage.listeners[0](
        message,
        { id: "extension-test" },
        resolve,
      );
      if (!accepted) resolve(null);
    });
  openTabs = [
    { id: 11, url: "https://people.zoho.com/hrportal123/zp" },
    { id: 12, url: "https://people.zoho.com/hrportal123/" },
  ];
  assert.equal((await send({ action: "updateAttendance" })).ok, true);
  assert.equal(storage.portalId, "hrportal123");
  assert.equal(bridgeTabIds.at(-1), 11);
  assert.ok(sessionStorage.attendanceData);
  assert.equal(storage.attendanceData, undefined);
  assert.equal(storage.lastSuccessAt, undefined);

  delete storage.portalId;
  openTabs.push({ id: 13, active: true, url: "https://people.zoho.com/hrportal456/" });
  const ambiguous = await send({ action: "updateLeave" });
  assert.equal(ambiguous.ok, false);
  assert.match(ambiguous.message, /Multiple Zoho portals/);
  assert.equal(storage.portalId, undefined);

  openTabs = [{ id: 11, url: "https://people.zoho.com/hrportal123/zp" }];
  sessionStorage.lastSuccessAt = 0;
  for (const listener of [...browser.tabs.onUpdated.listeners])
    listener(11, { status: "complete" }, openTabs[0]);
  await waitFor(() => storage.portalId === "hrportal123" && sessionStorage.lastSuccessAt === now);

  storage.portalId = "test-portal";
  openTabs = [{ id: 1 }];
  bridgeRequests.length = 0;
  bridgeTabIds.length = 0;
  const leaveResult = await send({ action: "updateLeave" });
  assert.equal(leaveResult.ok, true);
  assert.equal(storage.csrfToken, undefined);
  assert.deepEqual(
    bridgeRequests.map((item) => item.kind),
    ["report", "leave"],
  );
  assert.equal(bridgeRequests[1].employee, "123");
  assert.equal(sessionStorage.leavePortalId, "test-portal");
  assert.equal(sessionStorage.leaveData.balances[0].available, 4);
  assert.equal(sessionStorage.leaveData.requests[0].from, "2027-01-02");
  assert.equal(storage.leaveData, undefined);
  assert.equal(JSON.stringify(sessionStorage.leaveData).includes("private"), false);
  const cachedLeave = JSON.stringify(sessionStorage.leaveData);
  invalidLeave = true;
  const failedLeave = await send({ action: "updateLeave" });
  assert.equal(failedLeave.ok, false);
  assert.equal(JSON.stringify(sessionStorage.leaveData), cachedLeave);
  assert.equal(sessionStorage.leaveLastError.portalId, "test-portal");

  invalidLeave = false;
  openTabs = [
    { id: 4, active: true, url: "https://people.zoho.com/hrportal456/" },
    { id: 5, url: "https://people.zoho.com/test-portal/" },
  ];
  storage.portalId = "hrportal123";
  openTabs[1].url = "https://people.zoho.com/hrportal123/";
  assert.equal((await send({ action: "updateLeave" })).ok, true);
  assert.equal(bridgeTabIds.at(-1), 5);
  assert.equal(storage.portalId, "hrportal123");
  storage.portalId = "test-portal";
  openTabs = [{ id: 2 }, { id: 3, active: true }];
  storage.refreshMode = "existing";
  assert.equal((await send({ action: "updateLeave" })).ok, true);
  assert.equal(bridgeTabIds.at(-1), 3);
  assert.equal(createdTabs.length, 0);
  assert.equal(removedTabs.length, 0);

  openTabs = [];
  completeDuringGet = true;
  assert.equal((await send({ action: "updateAttendance" })).ok, true);
  completeDuringGet = false;
  assert.equal(createdTabs[0].url, "https://people.zoho.com/test-portal/");
  assert.equal(createdTabs[0].active, false);
  assert.equal(bridgeTabIds.at(-1), createdTabs[0].id);
  assert.equal(removedTabs.at(-1), createdTabs[0].id);
  assert.equal(sessionStorage.temporaryZohoTabIds, undefined);

  assert.equal((await send({ action: "fetchArchiveMonth", monthsAgo: 1 })).ok, true);
  assert.equal(bridgeTabIds.at(-1), createdTabs[1].id);
  assert.equal(removedTabs.at(-1), createdTabs[1].id);
  assert.ok(sessionStorage.archivedMonths);
  assert.equal(storage.archivedMonths, undefined);

  failReport = true;
  assert.equal((await send({ action: "updateLeave" })).ok, false);
  assert.equal(bridgeTabIds.at(-1), createdTabs[2].id);
  assert.equal(removedTabs.at(-1), createdTabs[2].id);
  assert.equal(sessionStorage.temporaryZohoTabIds, undefined);

  failReport = false;
  let unblockReport;
  reportBlock = new Promise((resolve) => {
    unblockReport = resolve;
  });
  const pendingLeave = send({ action: "updateLeave" });
  await waitFor(() => bridgeTabIds.at(-1) === createdTabs[3]?.id);
  browser.alarms.onAlarm.listeners[0]({ name: "zoho-periodic-refresh", scheduledTime: now });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(removedTabs.includes(createdTabs[3].id), false);
  unblockReport();
  assert.equal((await pendingLeave).ok, true);
  await waitFor(() => createdTabs.length === 5 && removedTabs.includes(createdTabs[4].id));
  assert.equal(removedTabs.filter((id) => id === createdTabs[3].id).length, 1);
  reportBlock = null;

  csrfCookiePresent = false;
  browser.cookies.onChanged.listeners[0]({
    cookie: { name: "CSRF_TOKEN", domain: "people.zoho.com" },
  });
  await waitFor(() => storage.zohoSignedIn === false);
  assert.equal(storage.csrfToken, undefined);

  const day = "2026-12-30";
  sessionStorage.lastSuccessAt = now;
  sessionStorage.attendanceData = {
    dayList: { [day]: { orgdate: day, tsecs: 28800 } },
    entries: { [day]: [{ fdate: `${day} 08:00:00`, tdate: "-" }] },
  };
  storage.reminders = { checkoutEnabled: true, quietEnabled: true };
  const onAlarm = browser.alarms.onAlarm.listeners[0];
  onAlarm({ name: "checkout-advance", scheduledTime: now });
  await waitFor(() => sessionStorage.gateState?.fired.includes("advance"));
  assert.equal(notifications.filter((item) => item.id === "checkout-advance").length, 1);
  onAlarm({ name: "checkout-advance", scheduledTime: now });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(notifications.filter((item) => item.id === "checkout-advance").length, 1);

  now = new Date(2026, 11, 30, 23, 15).getTime();
  sessionStorage.attendanceData.entries[day] = [{ fdate: `${day} 14:00:00`, tdate: "-" }];
  onAlarm({ name: "checkout-full", scheduledTime: now });
  await waitFor(() => sessionStorage.gateState?.fired.includes("full"));
  assert.equal(notifications.filter((item) => item.id === "full").length, 0);

  now = new Date(2026, 11, 30, 9, 30).getTime();
  sessionStorage.lastSuccessAt = now;
  sessionStorage.attendanceData.entries = {};
  sessionStorage.attendanceData.dayList[day].tsecs = 0;
  storage.reminders = { checkinEnabled: true, checkinDays: [3], quietEnabled: false };
  onAlarm({ name: "missing-checkin", scheduledTime: now });
  await waitFor(() => notifications.some((item) => item.id === "missing-checkin"));
  onAlarm({ name: "missing-checkin", scheduledTime: now });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(notifications.filter((item) => item.id === "missing-checkin").length, 1);

  for (const key of Object.keys(sessionStorage)) delete sessionStorage[key];
  assert.equal(sessionStorage.attendanceData, undefined);
  assert.equal(sessionStorage.leaveData, undefined);
  assert.equal(storage.portalId, "test-portal");
  assert.equal(storage.policy.cycleStartDay, 15);
  csrfCookiePresent = true;
  openTabs = [{ id: 1 }];
  const previousRequestCount = bridgeRequests.length;
  assert.equal((await send({ action: "updateAttendance" })).ok, true);
  assert.equal(bridgeRequests.length, previousRequestCount + 2);
  assert.ok(sessionStorage.attendanceData);
  assert.equal(storage.attendanceData, undefined);
});
