import type { BridgeFetchRequest, BridgeFetchResponse } from "../types/bridge";
import type { AttendanceData } from "../types/attendance";
import {
  mergeMonthPayloads,
  mergePolicy,
  getActiveWorkday,
  offsetTargets,
  workedTargets,
  validatePayload,
  classifyStatus,
  formatLocalDate,
  isOpenWorkday,
} from "../utils/policy";
import { normalizeLanguage, t, type Language } from "../utils/i18n";
import { parseLeaveData } from "../utils/leave";
import { portalIdFromUrl, portalIdsFromUrls } from "../utils/portal";
import { RECORD_CACHE_KEYS } from "../utils/cache";
import { isQuietTime, mergeReminders, nextCheckinReminder } from "../utils/reminders";

const ZOHO_ORIGIN = "https://people.zoho.com";
const ZOHO_TAB_PATTERN = "https://people.zoho.com/*";
const REFRESH_ALARM = "zoho-periodic-refresh";
const TEMP_TABS_KEY = "temporaryZohoTabIds";
const GATE_PART = "checkout-part";
const GATE_FULL = "checkout-full";
const GATE_SNOOZE_PART = "checkout-part-snooze";
const GATE_SNOOZE_FULL = "checkout-full-snooze";
const CHECKIN_REMINDER = "missing-checkin";
const CHECKOUT_ADVANCE = "checkout-advance";

let operationQueue: Promise<unknown> = Promise.resolve();
let gateQueue: Promise<void> = Promise.resolve();
let checkinScheduleQueue: Promise<void> = Promise.resolve();
let rearmQueue: Promise<void> = Promise.resolve();

function enqueueZohoOperation<T>(task: () => Promise<T>): Promise<T> {
  const next = operationQueue.then(task, task);
  operationQueue = next.catch(() => {});
  return next;
}

function enqueueGateOperation(task: () => Promise<void>): Promise<void> {
  const next = gateQueue.then(task);
  gateQueue = next.catch((error: unknown) => {
    console.error("Failed to update notification state.", error);
  });
  return next;
}

function fireGate(name: string, now: Date, notify: () => Promise<unknown>): Promise<void> {
  return enqueueGateOperation(async () => {
    const [stored, session] = await Promise.all([
      browser.storage.local.get("reminders"),
      browser.storage.session.get("gateState"),
    ]);
    const date = formatLocalDate(now);
    const gate = session.gateState as { date?: string; fired?: string[] } | undefined;
    const fired = gate?.date === date && Array.isArray(gate.fired) ? gate.fired : [];
    if (fired.includes(name)) return;
    if (!isQuietTime(now, mergeReminders(stored.reminders))) await notify();
    await browser.storage.session.set({ gateState: { date, fired: [...fired, name] } });
  });
}

async function readCsrfToken(): Promise<string | null> {
  let cookies: Array<{ value: string; partitionKey?: unknown }> = [];
  try {
    cookies = await browser.cookies.getAll({
      url: ZOHO_ORIGIN,
      name: "CSRF_TOKEN",
      partitionKey: {},
    } as Parameters<typeof browser.cookies.getAll>[0]);
  } catch {
    cookies = await browser.cookies.getAll({ url: ZOHO_ORIGIN, name: "CSRF_TOKEN" });
  }
  const partitioned = cookies.find((cookie) =>
    Boolean((cookie as { partitionKey?: unknown }).partitionKey),
  );
  const token = (partitioned ?? cookies[0])?.value?.trim() || null;
  await browser.storage.local.set({ zohoSignedIn: Boolean(token) });
  return token;
}

function cleanupOrphanedTempTabs(): Promise<void> {
  return enqueueZohoOperation(async () => {
    const stored = await browser.storage.session.get(TEMP_TABS_KEY);
    const ids = stored[TEMP_TABS_KEY];
    if (Array.isArray(ids)) {
      for (const id of ids) {
        if (typeof id === "number") await browser.tabs.remove(id).catch(() => {});
      }
    }
    await browser.storage.session.remove(TEMP_TABS_KEY);
  });
}

async function waitForTabComplete(tabId: number, timeoutMs = 20_000): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let finished = false;
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      browser.tabs.onUpdated.removeListener(onUpdated);
      browser.tabs.onRemoved.removeListener(onRemoved);
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(
      () => finish(new Error("Timed out waiting for temporary Zoho tab to load.")),
      timeoutMs,
    );
    const onUpdated = (updatedId: number, info: { status?: string }) => {
      if (updatedId === tabId && info.status === "complete") finish();
    };
    const onRemoved = (removedId: number) => {
      if (removedId === tabId)
        finish(new Error("Temporary Zoho tab closed before it finished loading."));
    };
    browser.tabs.onUpdated.addListener(onUpdated);
    browser.tabs.onRemoved.addListener(onRemoved);
    void browser.tabs.get(tabId).then(
      (tab) => {
        if (tab.status === "complete") finish();
      },
      (error: unknown) =>
        finish(error instanceof Error ? error : new Error("Failed to inspect temporary Zoho tab.")),
    );
  });
}

async function sendBridgeFetch(
  tabId: number,
  payload: BridgeFetchRequest,
): Promise<BridgeFetchResponse> {
  try {
    return (await browser.tabs.sendMessage(tabId, payload)) as BridgeFetchResponse;
  } catch {
    throw new Error("Reload the signed-in Zoho People tab before refreshing.");
  }
}

async function resolvePortalId(): Promise<string> {
  let stored = await browser.storage.local.get("portalId");
  let configured = typeof stored.portalId === "string" ? stored.portalId.trim() : "";
  if (configured) return configured;

  const tabs = await browser.tabs.query({ url: ZOHO_TAB_PATTERN });
  const portalIds = portalIdsFromUrls(tabs.map((tab) => tab.url));
  stored = await browser.storage.local.get("portalId");
  configured = typeof stored.portalId === "string" ? stored.portalId.trim() : "";
  if (configured) return configured;
  if (portalIds.length > 1)
    throw new Error("Multiple Zoho portals are open. Choose a Portal ID in extension options.");
  const detected = portalIds[0];
  if (!detected) throw new Error("Configure your Zoho Portal ID in extension options.");
  await browser.storage.local.set({ portalId: detected });
  return detected;
}

async function runWithZohoTab<T>(portalId: string, fn: (tabId: number) => Promise<T>): Promise<T> {
  const tabs = await browser.tabs.query({ url: ZOHO_TAB_PATTERN });
  const matching = tabs.filter((tab) => portalIdFromUrl(tab.url) === portalId);
  const generic = tabs.filter((tab) => !portalIdFromUrl(tab.url));
  const existing =
    matching.find((tab) => tab.active && tab.id != null) ??
    matching.find((tab) => tab.id != null) ??
    generic.find((tab) => tab.active && tab.id != null) ??
    generic.find((tab) => tab.id != null);
  if (existing?.id != null) return fn(existing.id);
  const created = await browser.tabs.create({
    url: `${ZOHO_ORIGIN}/${encodeURIComponent(portalId)}/`,
    active: false,
  });
  if (created.id == null) throw new Error("Failed to create temporary Zoho People tab.");
  try {
    const before = await browser.storage.session.get(TEMP_TABS_KEY);
    const ids = Array.isArray(before[TEMP_TABS_KEY]) ? (before[TEMP_TABS_KEY] as number[]) : [];
    await browser.storage.session.set({ [TEMP_TABS_KEY]: [...new Set([...ids, created.id])] });
    await waitForTabComplete(created.id);
    return await fn(created.id);
  } finally {
    await browser.tabs.remove(created.id).catch(() => {});
    const after = await browser.storage.session.get(TEMP_TABS_KEY);
    const remaining = Array.isArray(after[TEMP_TABS_KEY])
      ? (after[TEMP_TABS_KEY] as number[]).filter((id) => id !== created.id)
      : [];
    if (remaining.length) await browser.storage.session.set({ [TEMP_TABS_KEY]: remaining });
    else await browser.storage.session.remove(TEMP_TABS_KEY);
  }
}

async function ensurePeriodicAlarm(): Promise<void> {
  if (!(await browser.alarms.get(REFRESH_ALARM))) {
    browser.alarms.create(REFRESH_ALARM, { periodInMinutes: 15 });
  }
}

async function clearGate(name: string): Promise<void> {
  await browser.alarms.clear(name);
}

function formatGateTime(date: Date, lang: Language): string {
  return date.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
}

function rearmGateAlarms(): Promise<void> {
  const next = rearmQueue.then(rearmGateAlarmsNow);
  rearmQueue = next.catch((error: unknown) => {
    console.error("Failed to schedule checkout reminders.", error);
  });
  return next;
}

async function readAttendanceState() {
  const [settings, cache] = await Promise.all([
    browser.storage.local.get(["policy", "lang", "reminders"]),
    browser.storage.session.get(["attendanceData", "lastSuccessAt", "gateState"]),
  ]);
  return { ...settings, ...cache };
}

async function rearmGateAlarmsNow(): Promise<void> {
  const stored = await readAttendanceState();
  const policy = mergePolicy(stored.policy);
  const reminders = mergeReminders(stored.reminders);
  const data = stored.attendanceData as AttendanceData | null;
  await Promise.all([GATE_PART, GATE_FULL, CHECKOUT_ADVANCE].map(clearGate));
  if (!data) return;
  const now = new Date();
  const gateState = stored.gateState as { date?: string; fired?: string[] } | undefined;
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const fired = gateState?.date === today && Array.isArray(gateState.fired) ? gateState.fired : [];
  const active = getActiveWorkday(data, now, policy);
  if (!active) return;
  const modeTargets =
    policy.targetMode === "worked"
      ? workedTargets(
          data,
          `${active.checkin.getFullYear()}-${String(active.checkin.getMonth() + 1).padStart(2, "0")}-${String(active.checkin.getDate()).padStart(2, "0")}`,
          active.checkin,
          now,
          policy,
        )
      : offsetTargets(active.checkin, policy);
  const targets = [
    { name: GATE_PART, target: modeTargets.partTime, firedName: "part" },
    { name: GATE_FULL, target: modeTargets.fullTime, firedName: "full" },
  ];
  for (const item of targets) {
    if (!fired.includes(item.firedName) && item.target.getTime() > now.getTime()) {
      browser.alarms.create(item.name, { when: item.target.getTime() });
    }
  }
  const advance = modeTargets.fullTime.getTime() - reminders.checkoutLeadMinutes * 60_000;
  if (
    reminders.checkoutEnabled &&
    !fired.includes("advance") &&
    advance > now.getTime() &&
    isOpenWorkday(data, formatLocalDate(active.checkin), now)
  ) {
    await browser.alarms.create(CHECKOUT_ADVANCE, { when: advance });
  }
  await updateBadge(data, policy);
}

function scheduleCheckinReminder(): Promise<void> {
  const nextSchedule = checkinScheduleQueue.then(async () => {
    const stored = await browser.storage.local.get("reminders");
    const next = nextCheckinReminder(new Date(), mergeReminders(stored.reminders));
    await browser.alarms.clear(CHECKIN_REMINDER);
    if (next) await browser.alarms.create(CHECKIN_REMINDER, { when: next.getTime() });
  });
  checkinScheduleQueue = nextSchedule.catch((error: unknown) => {
    console.error("Failed to schedule check-in reminder.", error);
  });
  return nextSchedule;
}

async function updateBadge(
  data: AttendanceData | null = null,
  policy = mergePolicy(undefined),
): Promise<void> {
  const now = new Date();
  const stored = await readAttendanceState();
  const lang = normalizeLanguage(stored.lang);
  if (!data) {
    data = stored.attendanceData as AttendanceData | null;
    policy = mergePolicy(stored.policy);
  }
  const active = getActiveWorkday(data, now, policy);
  if (!active) {
    await browser.action.setBadgeText({ text: "" });
    await browser.action.setTitle({ title: t(lang, "badgeNoCheckIn") });
    return;
  }
  const targets =
    policy.targetMode === "worked"
      ? workedTargets(
          data!,
          `${active.checkin.getFullYear()}-${String(active.checkin.getMonth() + 1).padStart(2, "0")}-${String(active.checkin.getDate()).padStart(2, "0")}`,
          active.checkin,
          now,
          policy,
        )
      : offsetTargets(active.checkin, policy);
  const remaining = targets.fullTime.getTime() - now.getTime();
  const text =
    remaining <= 0
      ? "OK"
      : remaining >= 60 * 60_000
        ? `${Math.floor(remaining / 3600_000)}h`
        : `${Math.ceil(remaining / 60_000)}m`;
  await browser.action.setBadgeText({ text });
  await browser.action.setTitle({
    title: t(lang, "badgeTarget", { time: formatGateTime(targets.fullTime, lang) }),
  });
  const lateThreshold = new Date(active.checkin);
  lateThreshold.setHours(
    Math.floor(policy.lateEveningThresholdMinutes / 60),
    policy.lateEveningThresholdMinutes % 60,
    0,
    0,
  );
  await browser.action.setBadgeBackgroundColor({
    color: now.getTime() >= lateThreshold.getTime() ? "#d32f2f" : "#6b7280",
  });
}

async function scheduleLongDay(
  data: AttendanceData,
  policy: ReturnType<typeof mergePolicy>,
): Promise<void> {
  const now = new Date();
  const active = getActiveWorkday(data, now, policy);
  if (!active) return;
  const targets =
    policy.targetMode === "worked"
      ? workedTargets(
          data,
          `${active.checkin.getFullYear()}-${String(active.checkin.getMonth() + 1).padStart(2, "0")}-${String(active.checkin.getDate()).padStart(2, "0")}`,
          active.checkin,
          now,
          policy,
        )
      : offsetTargets(active.checkin, policy);
  if (targets.fullTime.getTime() <= now.getTime()) return;
  const threshold = new Date(active.checkin);
  threshold.setHours(
    Math.floor(policy.lateEveningThresholdMinutes / 60),
    policy.lateEveningThresholdMinutes % 60,
    0,
    0,
  );
  if (targets.fullTime.getTime() >= threshold.getTime()) {
    const stored = await browser.storage.local.get("lang");
    const lang = normalizeLanguage(stored.lang);
    await fireGate("longDay", now, () =>
      browser.notifications.create("long-day", {
        type: "basic",
        iconUrl: "/icon/128.png",
        title: t(lang, "notificationLongDay"),
        message: t(lang, "notificationLongDayMessage"),
        requireInteraction: true,
        buttons: [{ title: t(lang, "snooze") }],
      }),
    );
  }
}

async function performNormalRefresh(): Promise<{ ok: true } | { ok: false; message: string }> {
  return enqueueZohoOperation(async () => {
    try {
      const portalId = await resolvePortalId();
      const csrfToken = await readCsrfToken();
      if (!csrfToken) throw new Error("Not signed in to Zoho People.");
      const endpoint = `${ZOHO_ORIGIN}/${encodeURIComponent(portalId)}/AttendanceViewAction.zp`;
      const [previous, current] = await runWithZohoTab(portalId, async (tabId) => {
        const prev = await sendBridgeFetch(tabId, {
          type: "ZOHO_BRIDGE_FETCH",
          kind: "attendance",
          url: endpoint,
          csrfToken,
          monthsAgo: 1,
        });
        const curr = await sendBridgeFetch(tabId, {
          type: "ZOHO_BRIDGE_FETCH",
          kind: "attendance",
          url: endpoint,
          csrfToken,
          monthsAgo: 0,
        });
        return [prev, curr] as [BridgeFetchResponse, BridgeFetchResponse];
      });
      if (!previous.ok) throw new Error(previous.message);
      if (!current.ok) throw new Error(current.message);
      const prevCheck = validatePayload(previous.data);
      const currCheck = validatePayload(current.data);
      if (!prevCheck.ok) throw new Error(prevCheck.message);
      if (!currCheck.ok) throw new Error(currCheck.message);
      const merged = mergeMonthPayloads(prevCheck.data, currCheck.data);
      await browser.storage.session.set({ attendanceData: merged, lastSuccessAt: Date.now() });
      await browser.storage.session.remove("lastError");
      const policyStored = await browser.storage.local.get("policy");
      const policy = mergePolicy(policyStored.policy);
      await rearmGateAlarms();
      await scheduleLongDay(merged, policy);
      await updateBadge(merged, policy);
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown refresh error";
      await browser.storage.session.set({ lastError: { at: Date.now(), message } });
      await updateBadge();
      return { ok: false, message };
    }
  });
}

async function fetchArchiveMonth(
  monthsAgo: number,
): Promise<{ ok: true; month: string } | { ok: false; message: string }> {
  return enqueueZohoOperation(async () => {
    try {
      const now = new Date();
      const requested = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
      const month = `${requested.getFullYear()}-${String(requested.getMonth() + 1).padStart(2, "0")}`;
      const portalId = await resolvePortalId();
      const stored = await browser.storage.session.get("archivedMonths");
      const csrfToken = await readCsrfToken();
      if (!csrfToken) throw new Error("Not signed in to Zoho People.");
      const endpoint = `${ZOHO_ORIGIN}/${encodeURIComponent(portalId)}/AttendanceViewAction.zp`;
      const response = await runWithZohoTab(portalId, (tabId) =>
        sendBridgeFetch(tabId, {
          type: "ZOHO_BRIDGE_FETCH",
          kind: "attendance",
          url: endpoint,
          csrfToken,
          monthsAgo,
        }),
      );
      if (!response.ok) throw new Error(response.message);
      const validated = validatePayload(response.data, month);
      if (!validated.ok) throw new Error(validated.message);
      const archives =
        stored.archivedMonths && typeof stored.archivedMonths === "object"
          ? (stored.archivedMonths as Record<string, unknown>)
          : {};
      await browser.storage.session.set({
        archivedMonths: { ...archives, [month]: validated.data.dayList },
      });
      return { ok: true, month };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Unknown archive error" };
    }
  });
}

async function performLeaveRefresh(): Promise<{ ok: true } | { ok: false; message: string }> {
  return enqueueZohoOperation(async () => {
    let portalId = "";
    try {
      portalId = await resolvePortalId();
      const csrfToken = await readCsrfToken();
      if (!csrfToken) throw new Error("Not signed in to Zoho People.");
      const base = `${ZOHO_ORIGIN}/${encodeURIComponent(portalId)}`;
      const response = await runWithZohoTab(portalId, async (tabId) => {
        const report = await sendBridgeFetch(tabId, {
          type: "ZOHO_BRIDGE_FETCH",
          kind: "report",
          url: `${base}/AttendanceReportAction.zp`,
          csrfToken,
        });
        if (!report.ok) throw new Error(report.message);
        const ids = report.data;
        if (
          !ids ||
          typeof ids !== "object" ||
          !("employee" in ids) ||
          !("location" in ids) ||
          typeof ids.employee !== "string" ||
          typeof ids.location !== "string" ||
          !/^\d{1,30}$/.test(ids.employee) ||
          !/^\d{1,30}$/.test(ids.location)
        )
          throw new Error("Invalid Zoho report: missing employee or location identifier.");
        return sendBridgeFetch(tabId, {
          type: "ZOHO_BRIDGE_FETCH",
          kind: "leave",
          url: `${base}/leave_view_actions.zp`,
          csrfToken,
          employee: ids.employee,
          location: ids.location,
        });
      });
      if (!response.ok) throw new Error(response.message);
      const leaveData = parseLeaveData(response.data, formatLocalDate(new Date()));
      await browser.storage.session.set({
        leaveData,
        leavePortalId: portalId,
        leaveLastSuccessAt: Date.now(),
      });
      await browser.storage.session.remove("leaveLastError");
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown leave refresh error";
      await browser.storage.session.set({ leaveLastError: { at: Date.now(), message, portalId } });
      return { ok: false, message };
    }
  });
}

export default defineBackground(() => {
  void browser.storage.local
    .remove(["csrfToken", ...RECORD_CACHE_KEYS])
    .catch((error: unknown) => console.error("Failed to remove legacy local cache data.", error));
  void readCsrfToken().catch((error: unknown) =>
    console.error("Failed to check the Zoho session.", error),
  );
  void ensurePeriodicAlarm();
  void scheduleCheckinReminder();
  void cleanupOrphanedTempTabs();
  void performNormalRefresh();

  browser.runtime.onInstalled.addListener(() => {
    void ensurePeriodicAlarm();
    void scheduleCheckinReminder();
    void performNormalRefresh();
  });
  browser.runtime.onStartup.addListener(() => {
    void ensurePeriodicAlarm();
    void scheduleCheckinReminder();
    void cleanupOrphanedTempTabs();
    void performNormalRefresh();
  });

  browser.tabs.onUpdated.addListener((_tabId, info, tab) => {
    if (info.status !== "complete" || !portalIdFromUrl(tab.url)) return;
    void browser.storage.local
      .get("portalId")
      .then((stored) => {
        if (typeof stored.portalId !== "string" || !stored.portalId.trim())
          void performNormalRefresh();
      })
      .catch((error: unknown) => console.error("Failed to check the Zoho portal setting.", error));
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === CHECKIN_REMINDER) {
      void handleMissingCheckin(alarm.scheduledTime);
      return;
    }
    if (alarm.name === CHECKOUT_ADVANCE) {
      void handleAdvanceCheckout();
      return;
    }
    if (alarm.name === REFRESH_ALARM) {
      void cleanupOrphanedTempTabs();
      void performNormalRefresh();
      return;
    }
    if (alarm.name === GATE_PART || alarm.name === GATE_FULL) {
      void handleGate(alarm.name);
      return;
    }
    if (alarm.name === GATE_SNOOZE_PART || alarm.name === GATE_SNOOZE_FULL) {
      void handleGate(alarm.name === GATE_SNOOZE_FULL ? GATE_FULL : GATE_PART);
      return;
    }
  });

  browser.notifications.onButtonClicked.addListener((id) => {
    if (id === "part" || id === "full" || id === "checkout-part" || id === "checkout-full") {
      void browser.notifications.clear(id);
      void enqueueGateOperation(async () => {
        const stored = await browser.storage.session.get("gateState");
        const gateState = stored.gateState as { date?: string; fired?: string[] } | undefined;
        if (gateState && Array.isArray(gateState.fired)) {
          const gateName = id.includes("full") ? "full" : "part";
          await browser.storage.session.set({
            gateState: {
              ...gateState,
              fired: gateState.fired.filter((name) => name !== gateName),
            },
          });
        }
      });
      const snoozeName = id.includes("full") ? GATE_SNOOZE_FULL : GATE_SNOOZE_PART;
      browser.alarms.create(snoozeName, { delayInMinutes: 15 });
    }
  });

  browser.cookies.onChanged.addListener((changeInfo) => {
    if (
      changeInfo.cookie.name === "CSRF_TOKEN" &&
      changeInfo.cookie.domain.includes("people.zoho.com")
    ) {
      void readCsrfToken().then((token) => {
        if (token) void performNormalRefresh();
      });
    }
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (
      (area === "local" && (changes.policy || changes.reminders)) ||
      (area === "session" && changes.attendanceData)
    ) {
      void rearmGateAlarms();
    }
    if (area === "local" && changes.reminders) void scheduleCheckinReminder();
    if (area === "local" && changes.lang) {
      void updateBadge();
    }
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !message || typeof message !== "object") return false;
    const action = (message as { action?: unknown }).action;
    if (action === "updateAttendance") {
      void performNormalRefresh().then(sendResponse);
      return true;
    }
    if (action === "updateLeave") {
      void performLeaveRefresh().then(sendResponse);
      return true;
    }
    if (action === "fetchArchiveMonth") {
      const monthsAgo = (message as { monthsAgo?: unknown }).monthsAgo;
      if (
        typeof monthsAgo !== "number" ||
        !Number.isInteger(monthsAgo) ||
        monthsAgo < 1 ||
        monthsAgo > 24
      ) {
        sendResponse({ ok: false, message: "Invalid archive monthsAgo offset." });
        return true;
      }
      void fetchArchiveMonth(monthsAgo).then(sendResponse);
      return true;
    }
    return false;
  });
});

async function handleGate(name: string): Promise<void> {
  const isFull = name === GATE_FULL;
  const gateName = isFull ? "full" : "part";
  const stored = await readAttendanceState();
  const lang = normalizeLanguage(stored.lang);
  const policy = mergePolicy(stored.policy);
  const data = stored.attendanceData as AttendanceData | null;
  if (!data) return;
  const now = new Date();
  const active = getActiveWorkday(data, now, policy);
  if (!active) return;
  const targets =
    policy.targetMode === "worked"
      ? workedTargets(
          data,
          `${active.checkin.getFullYear()}-${String(active.checkin.getMonth() + 1).padStart(2, "0")}-${String(active.checkin.getDate()).padStart(2, "0")}`,
          active.checkin,
          now,
          policy,
        )
      : offsetTargets(active.checkin, policy);
  const target = isFull ? targets.fullTime : targets.partTime;
  const lateMs = now.getTime() - target.getTime();
  const lateText =
    lateMs >= 120_000 ? t(lang, "notificationLate", { minutes: Math.floor(lateMs / 60_000) }) : "";
  await fireGate(gateName, now, () =>
    browser.notifications.create(gateName, {
      type: "basic",
      iconUrl: "/icon/128.png",
      title: t(lang, isFull ? "notificationFull" : "notificationPart"),
      message:
        t(lang, "notificationTarget", {
          gate: t(lang, isFull ? "fullTime" : "partTime"),
          time: formatGateTime(target, lang),
        }) + lateText,
      requireInteraction: true,
      buttons: [{ title: t(lang, "snooze") }],
    }),
  );
}

async function handleMissingCheckin(scheduledTime: number): Promise<void> {
  await scheduleCheckinReminder();
  let stored = await readAttendanceState();
  const now = new Date();
  if (
    formatLocalDate(new Date(scheduledTime)) !== formatLocalDate(now) ||
    now.getTime() - scheduledTime > 30 * 60_000
  )
    return;
  const reminders = mergeReminders(stored.reminders);
  if (
    !reminders.checkinEnabled ||
    !reminders.checkinDays.includes(now.getDay()) ||
    isQuietTime(now, reminders)
  )
    return;
  if (
    typeof stored.lastSuccessAt !== "number" ||
    now.getTime() - stored.lastSuccessAt > 5 * 60_000
  ) {
    const result = await performNormalRefresh();
    if (!result.ok) return;
    stored = await readAttendanceState();
  }
  const current = new Date();
  const currentSettings = mergeReminders(stored.reminders);
  if (
    formatLocalDate(new Date(scheduledTime)) !== formatLocalDate(current) ||
    current.getTime() - scheduledTime > 30 * 60_000 ||
    !currentSettings.checkinEnabled ||
    !currentSettings.checkinDays.includes(current.getDay()) ||
    isQuietTime(current, currentSettings)
  )
    return;
  const data = stored.attendanceData as AttendanceData | null;
  if (!data) return;
  const policy = mergePolicy(stored.policy);
  const day = data.dayList[formatLocalDate(current)];
  if (
    getActiveWorkday(data, current, policy) ||
    Number(day?.leaveDaysTaken) > 0 ||
    classifyStatus(day?.status, policy)
  )
    return;
  const lang = normalizeLanguage(stored.lang);
  await fireGate("checkin", current, () =>
    browser.notifications.create(CHECKIN_REMINDER, {
      type: "basic",
      iconUrl: "/icon/128.png",
      title: t(lang, "notificationMissingCheckin"),
      message: t(lang, "notificationMissingCheckinMessage"),
    }),
  );
}

async function handleAdvanceCheckout(): Promise<void> {
  const stored = await readAttendanceState();
  const now = new Date();
  const reminders = mergeReminders(stored.reminders);
  const policy = mergePolicy(stored.policy);
  if (
    !reminders.checkoutEnabled ||
    typeof stored.lastSuccessAt !== "number" ||
    now.getTime() - stored.lastSuccessAt > policy.staleAfterMinutes * 60_000
  )
    return;
  const data = stored.attendanceData as AttendanceData | null;
  const active = getActiveWorkday(data, now, policy);
  if (!data || !active || !isOpenWorkday(data, formatLocalDate(active.checkin), now)) return;
  const target =
    policy.targetMode === "worked"
      ? workedTargets(data, formatLocalDate(active.checkin), active.checkin, now, policy).fullTime
      : offsetTargets(active.checkin, policy).fullTime;
  const remaining = target.getTime() - now.getTime();
  if (remaining <= 0) return;
  if (remaining > (reminders.checkoutLeadMinutes + 1) * 60_000) {
    await rearmGateAlarms();
    return;
  }
  const lang = normalizeLanguage(stored.lang);
  await fireGate("advance", now, () =>
    browser.notifications.create(CHECKOUT_ADVANCE, {
      type: "basic",
      iconUrl: "/icon/128.png",
      title: t(lang, "notificationAdvance"),
      message: t(lang, "notificationAdvanceMessage", { time: formatGateTime(target, lang) }),
    }),
  );
}
