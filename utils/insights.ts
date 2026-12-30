import { formatLocalDate, parseIsoDate } from "./policy.ts";
import { recordedSeconds } from "./calendar.ts";
import type { DayRecord } from "../types/attendance.ts";

export interface WeekTotal {
  start: string;
  end: string;
  seconds: number;
  hasData: boolean;
}

export function weeklyTotals(days: DayRecord[]): WeekTotal[] {
  const weeks: WeekTotal[] = [];
  let mondayKey = "";
  for (const day of days) {
    const key = typeof day.orgdate === "string" ? day.orgdate : "";
    const date = parseIsoDate(key);
    if (!date) throw new Error("Cannot group a day without a valid date.");
    const monday = new Date(date);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const group = formatLocalDate(monday);
    if (group !== mondayKey) {
      mondayKey = group;
      weeks.push({ start: key, end: key, seconds: 0, hasData: false });
    }
    const week = weeks[weeks.length - 1]!;
    week.end = key;
    const seconds = recordedSeconds(day);
    if (seconds !== null) {
      week.seconds += seconds;
      week.hasData = true;
    }
  }
  return weeks;
}

export function quotaRemaining(count: number, quota: number): { remaining: number; over: number } {
  return { remaining: Math.max(0, quota - count), over: Math.max(0, count - quota) };
}

export function comparableCycleEnd(
  currentStart: Date,
  today: Date,
  previousStart: Date,
  previousEnd: Date,
): Date {
  const current = new Date(
    currentStart.getFullYear(),
    currentStart.getMonth(),
    currentStart.getDate(),
  );
  const end = new Date(
    previousStart.getFullYear(),
    previousStart.getMonth(),
    previousStart.getDate(),
  );
  const todayKey = formatLocalDate(today);
  while (
    formatLocalDate(current) < todayKey &&
    formatLocalDate(end) < formatLocalDate(previousEnd)
  ) {
    current.setDate(current.getDate() + 1);
    end.setDate(end.getDate() + 1);
  }
  return end;
}
