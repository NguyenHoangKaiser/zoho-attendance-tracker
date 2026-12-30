import type { AttendanceData, AttendanceEntry, DayRecord } from "../types/attendance.ts";

export type TargetMode = "offset" | "worked";

export interface Policy {
  cycleStartDay: number;
  fullDayHours: number;
  shortDayHours: number;
  earlyPartTimeMinutes: number;
  earlyFullTimeMinutes: number;
  latePartTimeMinutes: number;
  lateFullTimeMinutes: number;
  lateStartAfterMinutes: number;
  lateEveningThresholdMinutes: number;
  targetMode: TargetMode;
  sixEightQuota: number;
  attendanceRequestQuota: number;
  violationsQuota: number;
  staleAfterMinutes: number;
  holidayWords: string[];
  weekendWords: string[];
}

export const DEFAULT_POLICY: Policy = {
  cycleStartDay: 21,
  fullDayHours: 8,
  shortDayHours: 6,
  earlyPartTimeMinutes: 435,
  earlyFullTimeMinutes: 555,
  latePartTimeMinutes: 360,
  lateFullTimeMinutes: 480,
  lateStartAfterMinutes: 795,
  lateEveningThresholdMinutes: 1170,
  targetMode: "offset",
  sixEightQuota: 5,
  attendanceRequestQuota: 3,
  violationsQuota: 3,
  staleAfterMinutes: 30,
  holidayWords: ["holiday", "ngày lễ", "nghỉ lễ"],
  weekendWords: ["weekend", "week off", "weekly off", "off day"],
};

export function mergePolicy(partial: unknown): Policy {
  if (!partial || typeof partial !== "object" || Array.isArray(partial)) {
    return {
      ...DEFAULT_POLICY,
      holidayWords: [...DEFAULT_POLICY.holidayWords],
      weekendWords: [...DEFAULT_POLICY.weekendWords],
    };
  }
  const p = partial as Record<string, unknown>;
  const result: Policy = {
    ...DEFAULT_POLICY,
    holidayWords: [...DEFAULT_POLICY.holidayWords],
    weekendWords: [...DEFAULT_POLICY.weekendWords],
  };
  const finiteKeys: (keyof Policy)[] = [
    "cycleStartDay",
    "fullDayHours",
    "shortDayHours",
    "earlyPartTimeMinutes",
    "earlyFullTimeMinutes",
    "latePartTimeMinutes",
    "lateFullTimeMinutes",
    "lateStartAfterMinutes",
    "lateEveningThresholdMinutes",
    "sixEightQuota",
    "attendanceRequestQuota",
    "violationsQuota",
    "staleAfterMinutes",
  ];
  for (const key of finiteKeys) {
    if (typeof p[key] === "number" && Number.isFinite(p[key])) {
      (result as unknown as Record<string, unknown>)[key] = p[key];
    }
  }
  if (p.targetMode === "offset" || p.targetMode === "worked") result.targetMode = p.targetMode;
  if (p.cycleStartDay !== undefined) {
    const n = Number(p.cycleStartDay);
    if (Number.isInteger(n) && n >= 1 && n <= 28) result.cycleStartDay = n;
  }
  if (result.shortDayHours >= result.fullDayHours) {
    result.shortDayHours = DEFAULT_POLICY.shortDayHours;
    result.fullDayHours = DEFAULT_POLICY.fullDayHours;
  }
  if (typeof p.holidayWords === "string") {
    result.holidayWords = normalizeKeywords(p.holidayWords);
  } else if (Array.isArray(p.holidayWords)) {
    result.holidayWords = p.holidayWords
      .map(String)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  if (typeof p.weekendWords === "string") {
    result.weekendWords = normalizeKeywords(p.weekendWords);
  } else if (Array.isArray(p.weekendWords)) {
    result.weekendWords = p.weekendWords
      .map(String)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  if (!result.holidayWords.length) result.holidayWords = [...DEFAULT_POLICY.holidayWords];
  if (!result.weekendWords.length) result.weekendWords = [...DEFAULT_POLICY.weekendWords];
  return result;
}

export function normalizeKeywords(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || s === "-") return null;
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) {
    const datePart = iso[1]!;
    const d = new Date(
      Number(datePart.slice(0, 4)),
      Number(datePart.slice(5, 7)) - 1,
      Number(datePart.slice(8, 10)),
    );
    if (iso[2] !== undefined) d.setHours(Number(iso[2]), Number(iso[3]!), Number(iso[4] ?? 0), 0);
    else d.setHours(0, 0, 0, 0);
    return isValidDate(d) ? d : null;
  }
  const display = s.match(
    /^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s*-\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i,
  );
  if (display) {
    const months = [
      "jan",
      "feb",
      "mar",
      "apr",
      "may",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ];
    const month = months.indexOf(display[2]!.toLowerCase());
    if (month < 0) return null;
    let hour = Number(display[4]!);
    const meridiem = display[7]?.toUpperCase();
    if (meridiem === "PM" && hour < 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    const d = new Date(
      Number(display[3]),
      month,
      Number(display[1]),
      hour,
      Number(display[5]),
      Number(display[6] ?? 0),
      0,
    );
    return isValidDate(d) ? d : null;
  }
  return null;
}

export function isValidDate(date: Date): boolean {
  return !Number.isNaN(date.getTime());
}

export function normalizeOrgdate(value: unknown): string | null {
  const date = parseIsoDate(value);
  if (!date) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function normalizeEntries(
  entries: Record<string, unknown> | undefined,
): Record<string, AttendanceEntry[] | unknown[]> {
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) return {};
  const out: Record<string, AttendanceEntry[] | unknown[]> = {};
  for (const [key, value] of Object.entries(entries)) {
    out[key] = Array.isArray(value)
      ? value.map((item) => (item && typeof item === "object" ? { ...(item as object) } : item))
      : [];
  }
  return out;
}

export function validatePayload(
  payload: unknown,
  requestedMonth?: string,
): { ok: true; data: AttendanceData } | { ok: false; message: string } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload))
    return { ok: false, message: "Invalid Zoho response: expected an object." };
  const raw = payload as Record<string, unknown>;
  const dayList = raw.dayList;
  if (
    !dayList ||
    typeof dayList !== "object" ||
    Array.isArray(dayList) ||
    Object.keys(dayList).length === 0
  ) {
    return { ok: false, message: "Invalid Zoho response: missing dayList." };
  }
  let hasNumericTsecs = false;
  let hasRequestedMonth = false;
  const normalized: Record<string, DayRecord> = {};
  for (const [key, value] of Object.entries(dayList)) {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return { ok: false, message: "Invalid Zoho response: malformed day record." };
    const day = value as DayRecord;
    const date = normalizeOrgdate(day.orgdate);
    if (!date) return { ok: false, message: "Invalid Zoho response: unsupported orgdate." };
    if (typeof day.tsecs === "number" && Number.isFinite(day.tsecs)) hasNumericTsecs = true;
    if (requestedMonth && date.startsWith(requestedMonth)) hasRequestedMonth = true;
    normalized[date] = { ...day, orgdate: date };
  }
  if (!hasNumericTsecs)
    return { ok: false, message: "Invalid Zoho response: no numeric recorded hours." };
  if (requestedMonth && !hasRequestedMonth)
    return { ok: false, message: `Zoho did not return the requested month ${requestedMonth}.` };
  return {
    ok: true,
    data: {
      ...raw,
      dayList: normalized,
      entries: normalizeEntries(raw.entries as Record<string, unknown> | undefined),
    },
  };
}

export function mergeMonthPayloads(
  previous: AttendanceData,
  current: AttendanceData,
): AttendanceData {
  const dayList: Record<string, DayRecord> = { ...previous.dayList, ...current.dayList };
  const entries: Record<string, AttendanceEntry[] | unknown[]> = {
    ...previous.entries,
    ...current.entries,
  };
  return { dayList, entries };
}

export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getPayrollCycle(now: Date, policy: Policy): { start: Date; end: Date } {
  const cycleStart =
    now.getDate() >= policy.cycleStartDay
      ? new Date(now.getFullYear(), now.getMonth(), policy.cycleStartDay)
      : new Date(now.getFullYear(), now.getMonth() - 1, policy.cycleStartDay);
  const next = new Date(cycleStart.getFullYear(), cycleStart.getMonth() + 1, policy.cycleStartDay);
  const end = new Date(next.getTime() - 1000);
  return { start: cycleStart, end };
}

export function getPayrollCycleAtOffset(
  now: Date,
  policy: Policy,
  monthsAgo: number,
): { start: Date; end: Date } {
  const start = getPayrollCycle(now, policy).start;
  const anchor = new Date(start.getFullYear(), start.getMonth() - monthsAgo, start.getDate());
  return getPayrollCycle(anchor, policy);
}

export function getActiveWorkday(
  data: AttendanceData | null,
  now = new Date(),
  policy = DEFAULT_POLICY,
): { checkin: Date; isFromYesterday: boolean } | null {
  if (!data) return null;
  const todayKey = formatLocalDate(now);
  const todayEntries = data.entries[todayKey];
  let checkin = earliestCheckin(todayEntries);
  if (checkin) return { checkin, isFromYesterday: false };
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = formatLocalDate(yesterday);
  const yesterdayCheckin = earliestCheckin(data.entries[yesterdayKey]);
  if (!yesterdayCheckin) return null;
  const target = offsetTargets(yesterdayCheckin, policy).fullTime;
  if (target.getTime() > now.getTime()) return { checkin: yesterdayCheckin, isFromYesterday: true };
  return null;
}

export function earliestCheckin(entries: AttendanceEntry[] | unknown[] | undefined): Date | null {
  if (!entries) return null;
  const dates: Date[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const start = parseIsoDate((entry as AttendanceEntry).fdate);
    if (start) dates.push(start);
  }
  if (!entries.length) {
    // Support punch-array values such as ["08:00", "17:00"].
  }
  for (const entry of entries) {
    if (typeof entry === "string") {
      const date = parseIsoDate(entry);
      if (date) dates.push(date);
    }
  }
  return dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null;
}

export function offsetTargets(checkin: Date, policy: Policy): { partTime: Date; fullTime: Date } {
  const minutes = checkin.getHours() * 60 + checkin.getMinutes();
  const late = minutes >= policy.lateStartAfterMinutes;
  const part = late ? policy.latePartTimeMinutes : policy.earlyPartTimeMinutes;
  const full = late ? policy.lateFullTimeMinutes : policy.earlyFullTimeMinutes;
  return {
    partTime: new Date(checkin.getTime() + part * 60_000),
    fullTime: new Date(checkin.getTime() + full * 60_000),
  };
}

export function isOpenWorkday(data: AttendanceData, dateKey: string, now: Date): boolean {
  const entries = data.entries[dateKey];
  if (!entries?.length) return false;
  if (typeof entries[0] === "object" && entries[0] !== null) {
    return entries.some(
      (entry) =>
        !entry ||
        typeof entry !== "object" ||
        (entry as AttendanceEntry).tdate === "-" ||
        (entry as AttendanceEntry).tdate === "" ||
        (entry as AttendanceEntry).tdate == null,
    );
  }
  return entries.length % 2 === 1;
}

export function calculateWorkedTime(data: AttendanceData, dateKey: string, now: Date): number {
  const entries = data.entries[dateKey];
  if (!entries?.length) return 0;
  if (typeof entries[0] === "object" && entries[0] !== null) {
    let ms = 0;
    for (const entry of entries) {
      if (!entry || typeof entry !== "object") continue;
      const start = parseIsoDate((entry as AttendanceEntry).fdate);
      if (!start) continue;
      if (normalizeOrgdate((entry as AttendanceEntry).fdate) !== dateKey) continue;
      const rawEnd = (entry as AttendanceEntry).tdate;
      if (rawEnd === "-" || rawEnd === "" || rawEnd == null) {
        ms += Math.max(0, now.getTime() - start.getTime());
      } else {
        const end = parseIsoDate(rawEnd);
        if (end) ms += Math.max(0, end.getTime() - start.getTime());
      }
    }
    return ms;
  }
  let ms = 0;
  for (let i = 0; i + 1 < entries.length; i += 2) {
    const start = parseIsoDate(entries[i]);
    const end = parseIsoDate(entries[i + 1]);
    if (start && end) ms += Math.max(0, end.getTime() - start.getTime());
  }
  if (entries.length % 2 === 1) {
    const start = parseIsoDate(entries[entries.length - 1]);
    if (start) ms += Math.max(0, now.getTime() - start.getTime());
  }
  return ms;
}

export function workedTargets(
  data: AttendanceData,
  dateKey: string,
  checkin: Date,
  now: Date,
  policy: Policy,
): { partTime: Date; fullTime: Date; workedMs: number; open: boolean } {
  const workedMs = calculateWorkedTime(data, dateKey, now);
  const open = isOpenWorkday(data, dateKey, now);
  if (!open) return { ...offsetTargets(checkin, policy), workedMs, open: false };
  return {
    partTime: new Date(now.getTime() + 6 * 60 * 60_000 - workedMs),
    fullTime: new Date(now.getTime() + 8 * 60 * 60_000 - workedMs),
    workedMs,
    open: true,
  };
}

export function isAttendanceRequest(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.keys(value).length > 0;
  return typeof value === "string" && value.trim().length > 0;
}

export function classifyStatus(status: unknown, policy: Policy): "holiday" | "weekend" | null {
  if (typeof status !== "string") return null;
  const text = status.toLowerCase();
  if (policy.holidayWords.some((word) => text.includes(word.toLowerCase()))) return "holiday";
  if (policy.weekendWords.some((word) => text.includes(word.toLowerCase()))) return "weekend";
  return null;
}
