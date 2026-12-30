/**
 * Fields observed in Zoho People responses. These are not an official API
 * contract: validate untrusted JSON before using it, and expect extra fields.
 */

/** JSON numeric IDs may exceed Number.MAX_SAFE_INTEGER; preserve their raw digits. */
export type ZohoId = string | number;

/** AttendanceViewAction.zp, mode=getAttList. Keys are not necessarily dates. */
export interface ZohoAttendanceResponse {
  dayList?: Record<string, ZohoAttendanceDay>;
  entries?: Record<string, (ZohoAttendanceEntry | string)[]>;
  [key: string]: unknown;
}

export interface ZohoAttendanceDay {
  orgdate?: string;
  tsecs?: number | string;
  status?: string;
  leaveDaysTaken?: number | string;
  approvalInfo?: unknown;
  [key: string]: unknown;
}

export interface ZohoAttendanceEntry {
  fdate?: string;
  tdate?: string;
  [key: string]: unknown;
}

/** AttendanceReportAction.zp, mode=getMonthReportForUser. */
export interface ZohoAttendanceReportResponse {
  isViewAllowedForPayableHrs?: boolean;
  isPermissionConfigured?: boolean;
  isOTApprovalEnabled?: boolean;
  showOverDevTime?: number;
  isViewAllowedForPaidBrkHrs?: boolean;
  isViewAllowedForUnPaidBrkHrs?: boolean;
  weekDetails?: ZohoAttendanceWeekDetails;
  [key: string]: unknown;
}

export interface ZohoAttendanceWeekDetails {
  /** Employee record identifier used by the leave endpoint. */
  eno?: string;
  /** May be a JSON number too large for safe JavaScript number precision. */
  locationId?: ZohoId;
  empId?: string;
  empId1?: string;
  zuId?: ZohoId;
  name?: string;
  noEnName?: string;
  emailId?: string;
  mailId?: string;
  empStat?: number;
  workingHrs?: string;
  workingHours_tsecs?: number;
  tsecs?: number;
  tHrs?: string;
  totalWorkedDays_count?: number;
  totalWorkedDaysInSecs?: number;
  exp_workingDays_count?: number;
  exp_workingDaysInSecs?: number;
  totalPaidDays_count?: number;
  totalPaidOffDays_count?: number;
  totalPaidOffDaysInSecs?: number;
  totalUnPaidOffDays_count?: number;
  totalUnPaidOffDaysInSecs?: number;
  totalPayDaysInSecs?: number;
  totalAbsentDaysInSecs?: number;
  absent_count?: number;
  present_count?: number;
  leave_count?: number;
  leave_hours?: string;
  leavesecs?: number;
  lop_leave_count?: number;
  lop_leave_hours?: string;
  lop_leave_secs?: number;
  onduty_count?: number;
  onduty_hours?: string;
  ondutysecs?: number;
  holiday_count?: number;
  totalHolidayDaysInSecs?: number;
  weekend_count?: number;
  totalWeekendCount?: number;
  totalWeekendDaysInSecs?: number;
  totalPaidBreakHours?: string;
  totalPaidBreakInSecs?: number;
  totalUnPaidBreakHours?: string;
  totalUnPaidBreakInSecs?: number;
  totalPermissionHours?: string;
  totalPermissionInSecs?: number;
  cumulativeOvertime?: number;
  overTime_tsecs?: number;
  regularWorkingHours?: number;
  lateNightWorkingHours?: number;
  isLateNightTrackingEnabled?: boolean;
  holiday_ot?: number;
  holiday_reg_ot?: number;
  holiday_lateNight_ot?: number;
  weekend_ot?: number;
  weekend_reg_ot?: number;
  weekend_lateNight_ot?: number;
  statWeekend_ot?: number;
  statWeekend_reg_ot?: number;
  statWeekend_lateNight_ot?: number;
  nonStatWeekend_ot?: number;
  nonStatWeekend_reg_ot?: number;
  nonStatWeekend_lateNight_ot?: number;
  nonWkndHoliday_ot?: number;
  nonWkndHoliday_reg_ot?: number;
  nonWkndHoliday_lateNight_ot?: number;
  regWeekendHours?: number;
  zp_HolidayCount?: number;
  zp_HolidaySecs?: number;
  zp_weekendCount?: number;
  zp_weekendSecs?: number;
  pp_expectedPaidDays?: number;
  pp_expectedPaidDaysInSecs?: number;
  pp_PaidOffDays?: number;
  pp_PaidOffDaysInsecs?: number;
  fullPayForHalfDayCount?: number;
  fullPayforHalfWorkingDay?: number;
  devTime_tsecs?: number;
  tdays?: number;
  total_count?: number;
  [key: string]: unknown;
}

/** leave_view_actions.zp, key=newlist_view. May include personal leave details. */
export interface ZohoLeaveResponse {
  status?: string;
  data?: (ZohoLeaveEntry | ZohoHolidayEntry | Record<string, unknown>)[];
  report?: ZohoLeaveReport[];
  fullDayMins?: number;
  allowAdd?: boolean;
  [key: string]: unknown;
}

export interface ZohoLeaveEntry {
  isLeave: true;
  recordId?: ZohoId;
  employeeName?: string;
  reason?: string;
  leavetype?: string;
  leavetypeId?: ZohoId;
  leaveTaken?: number;
  leaveUnit?: string;
  approvalStatus?: number;
  approvalStatusDisplay?: string;
  fromDate?: string;
  toDate?: string;
  ddate?: string;
  from?: string;
  to?: string;
  fromDay?: string;
  toDay?: string;
  disfromDay?: string;
  distoDay?: string;
  isDayLeave?: boolean;
  isOneDay?: boolean;
  isUpcoming?: boolean;
  allowExtend?: boolean;
  type?: number;
  leavetypeColor?: string;
  leavecolorValue?: number;
  dayDetails?: ZohoLeaveDayDetails[];
  [key: string]: unknown;
}

export interface ZohoLeaveDayDetails {
  date?: string;
  display?: string;
  leaveSession?: number;
  leavecount?: string;
  ishalfday?: boolean;
  ishalfholiday?: boolean;
  isLeaveFirst?: boolean;
  [key: string]: unknown;
}

export interface ZohoHolidayEntry {
  isHoliday: true;
  date?: string;
  disDate?: string;
  day?: string;
  name?: string;
  desc?: string;
  holidayClassification?: string;
  isOptional?: boolean;
  isUpcoming?: boolean;
  [key: string]: unknown;
}

export interface ZohoLeaveReport {
  erecno?: ZohoId;
  id?: ZohoId;
  location?: ZohoId;
  name?: string;
  photo?: string;
  emp_disabled?: boolean;
  absentDays?: number;
  absentHours?: number;
  bookedLeavesDays?: number;
  bookedLeavesHours?: number;
  allowAdd?: boolean;
  leavetypes?: ZohoLeaveTypeBalance[];
  [key: string]: unknown;
}

export interface ZohoLeaveTypeBalance {
  leavetype_id?: ZohoId;
  leavetypeid?: ZohoId;
  name?: string;
  typeConstant?: string;
  type?: number;
  available?: number;
  used?: number;
  planned?: number;
  taken?: number;
  leavetypeUnit?: string;
  validFrom?: string;
  displayBalance?: boolean;
  doNotDisplayBalance?: boolean;
  isdayleave?: boolean;
  isOneTime?: boolean;
  isV2?: boolean;
  showFullSummary?: boolean;
  unit?: number;
  sequenceId?: number;
  color?: number;
  dbcolor?: string;
  icon?: string;
  [key: string]: unknown;
}
