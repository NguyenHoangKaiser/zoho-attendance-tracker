export interface DayRecord {
  orgdate?: unknown;
  tsecs?: unknown;
  status?: unknown;
  leaveDaysTaken?: unknown;
  approvalInfo?: unknown;
  [key: string]: unknown;
}

export interface AttendanceEntry {
  fdate?: unknown;
  tdate?: unknown;
  [key: string]: unknown;
}

export interface AttendanceData {
  dayList: Record<string, DayRecord>;
  entries: Record<string, AttendanceEntry[] | unknown[]>;
  [key: string]: unknown;
}
