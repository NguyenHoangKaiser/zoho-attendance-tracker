import type { LeaveBalance, LeaveData, LeaveRequest } from "../types/leave.ts";

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function parseReportIdentifiers(raw: string): { employee: string; location: string } {
  const json = raw.replace(/("locationId"\s*:\s*)(\d+)(?=\s*[,}])/g, '$1"$2"');
  const parsed: unknown = JSON.parse(json);
  if (!isObject(parsed) || !isObject(parsed.weekDetails)) {
    throw new Error("Invalid Zoho report: missing employee information.");
  }
  const { eno, locationId } = parsed.weekDetails;
  if (
    typeof eno !== "string" ||
    !/^\d+$/.test(eno) ||
    typeof locationId !== "string" ||
    !/^\d+$/.test(locationId)
  ) {
    throw new Error("Invalid Zoho report: missing employee or location identifier.");
  }
  return { employee: eno, location: locationId };
}

function leaveDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(value);
  if (!match) return null;
  const month = [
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
  ].indexOf(match[2]!.toLowerCase());
  if (month < 0) return null;
  const date = new Date(Number(match[3]), month, Number(match[1]));
  if (
    date.getFullYear() !== Number(match[3]) ||
    date.getMonth() !== month ||
    date.getDate() !== Number(match[1])
  )
    return null;
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function parseLeaveData(value: unknown, today: string): LeaveData {
  if (
    !isObject(value) ||
    value.status !== "success" ||
    !Array.isArray(value.data) ||
    !Array.isArray(value.report) ||
    value.report.length !== 1 ||
    !isObject(value.report[0]) ||
    !Array.isArray(value.report[0].leavetypes)
  ) {
    throw new Error("Invalid Zoho leave response.");
  }
  const balances: LeaveBalance[] = [];
  for (const item of value.report[0].leavetypes) {
    if (!isObject(item)) throw new Error("Invalid Zoho leave balance.");
    if (item.displayBalance !== true || item.doNotDisplayBalance === true) continue;
    if (
      typeof item.name !== "string" ||
      typeof item.available !== "number" ||
      !Number.isFinite(item.available) ||
      typeof item.used !== "number" ||
      !Number.isFinite(item.used) ||
      typeof item.leavetypeUnit !== "string"
    )
      throw new Error("Invalid Zoho leave balance.");
    balances.push({
      name: item.name,
      available: item.available,
      used: item.used,
      unit: item.leavetypeUnit,
    });
  }
  const requests: LeaveRequest[] = [];
  for (const item of value.data) {
    if (!isObject(item)) throw new Error("Invalid Zoho leave entry.");
    if (item.isLeave !== true) continue;
    const from = leaveDate(item.fromDate);
    const to = leaveDate(item.toDate);
    if (
      !from ||
      !to ||
      from > to ||
      typeof item.leavetype !== "string" ||
      typeof item.approvalStatusDisplay !== "string"
    ) {
      throw new Error("Invalid Zoho leave entry.");
    }
    if (to >= today)
      requests.push({ type: item.leavetype, from, to, status: item.approvalStatusDisplay });
  }
  return { balances, requests };
}
