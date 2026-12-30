import { classifyStatus, isAttendanceRequest, type Policy } from "./policy.ts";
import type { DayRecord } from "../types/attendance.ts";

export type CalendarStatus =
  | "full"
  | "short"
  | "low"
  | "leave"
  | "absent"
  | "holiday"
  | "weekend"
  | "request"
  | "no-record"
  | "future";

export function recordedSeconds(day: DayRecord | undefined): number | null {
  return typeof day?.tsecs === "number" && Number.isFinite(day.tsecs) && day.tsecs >= 0
    ? day.tsecs
    : null;
}

export function getCalendarStatus(
  day: DayRecord | undefined,
  date: string,
  today: string,
  policy: Policy,
): CalendarStatus {
  const seconds = recordedSeconds(day) ?? 0;
  if (day && Number(day.leaveDaysTaken) > 0) return "leave";
  if (day && isAttendanceRequest(day.approvalInfo)) return "request";
  if (day?.status === "Absent") return "absent";
  if (seconds >= policy.fullDayHours * 3600) return "full";
  if (seconds >= policy.shortDayHours * 3600) return "short";
  if (seconds > 0) return "low";
  const nonWorking = classifyStatus(day?.status, policy);
  if (nonWorking) return nonWorking;
  return date > today ? "future" : "no-record";
}

export function summarizeCalendar(days: DayRecord[]) {
  let recordedDays = 0;
  let totalSeconds = 0;
  let hoursAvailable = false;
  let requests = 0;
  for (const day of days) {
    const seconds = recordedSeconds(day);
    if (seconds !== null) {
      hoursAvailable = true;
      totalSeconds += seconds;
      if (seconds > 0) recordedDays++;
    }
    if (isAttendanceRequest(day.approvalInfo)) requests++;
  }
  return { recordedDays, totalSeconds, hoursAvailable, requests };
}
