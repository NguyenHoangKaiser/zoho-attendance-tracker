import { useState } from "preact/hooks";
import { formatLocalDate, isAttendanceRequest, type Policy } from "../../utils/policy";
import type { DayRecord } from "../../types/attendance";
import {
  getCalendarStatus,
  recordedSeconds,
  summarizeCalendar,
  type CalendarStatus,
} from "../../utils/calendar";
import { formatDuration, t, type Language, type TranslationKey } from "../../utils/i18n";

const STATUS_LABELS = {
  full: "fullDay",
  short: "shortDay",
  low: "lowDay",
  leave: "leave",
  absent: "absent",
  holiday: "holiday",
  weekend: "weekend",
  request: "request",
  "no-record": "noRecordDay",
  future: "future",
} as const satisfies Record<CalendarStatus, TranslationKey>;

interface CalendarProps {
  cycleStart: Date;
  cycleEnd: Date;
  days: DayRecord[];
  policy: Policy;
  todayKey: string;
  lang: Language;
}

export function CycleCalendar({
  cycleStart,
  cycleEnd,
  days,
  policy,
  todayKey,
  lang,
}: CalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const gridStart = new Date(cycleStart);
  gridStart.setDate(gridStart.getDate() - ((gridStart.getDay() + 6) % 7));
  const dayMap = new Map(days.map((day) => [String(day.orgdate), day]));
  const summary = summarizeCalendar(days);
  const selectedDay = selectedDate ? dayMap.get(selectedDate) : undefined;
  const selectedSeconds = recordedSeconds(selectedDay);
  const selectedDateValue = selectedDate ? datesFromKey(selectedDate) : null;
  const dates: Date[] = [];
  for (
    const date = new Date(gridStart);
    date <= cycleEnd || date.getDay() !== 1;
    date.setDate(date.getDate() + 1)
  ) {
    dates.push(new Date(date));
  }
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(2024, 0, index + 1);
    return date.toLocaleDateString(lang, { weekday: "short" });
  });

  return (
    <>
      <section class="calendar-summary" aria-labelledby="calendar-summary-title">
        <h2 id="calendar-summary-title">{t(lang, "cycleSummary")}</h2>
        <div class="calendar-summary-stats">
          <div>
            <span>{t(lang, "recordedDays")}</span>
            <strong>{summary.hoursAvailable ? summary.recordedDays : "—"}</strong>
          </div>
          <div>
            <span>{t(lang, "totalHours")}</span>
            <strong>
              {summary.hoursAvailable ? formatDuration(summary.totalSeconds, lang) : "—"}
            </strong>
          </div>
          <div>
            <span>{t(lang, "attendanceRequests")}</span>
            <strong>{days.length ? summary.requests : "—"}</strong>
          </div>
        </div>
        <p>{t(lang, "availableRecordsHint")}</p>
      </section>
      <div class="calendar-grid">
        {weekdays.map((name, index) => (
          <span class="weekday" key={index}>
            {name}
          </span>
        ))}
        {dates.map((date) => {
          const key = formatLocalDate(date);
          if (date < cycleStart || date > cycleEnd) {
            return <div class="calendar-day outside" aria-hidden="true" key={key} />;
          }
          const day = dayMap.get(key);
          const status = getCalendarStatus(day, key, todayKey, policy);
          const seconds = recordedSeconds(day);
          const label = `${date.toLocaleDateString(lang, { dateStyle: "full" })}: ${t(lang, STATUS_LABELS[status])}${seconds ? ` · ${formatDuration(seconds, lang)}` : ""}${key === todayKey ? ` · ${t(lang, "today")}` : ""}`;
          return (
            <button
              type="button"
              class={`calendar-day ${status} ${key === todayKey ? "today" : ""} ${key === selectedDate ? "selected" : ""}`}
              title={label}
              aria-label={label}
              aria-pressed={key === selectedDate}
              onClick={() => setSelectedDate(key)}
              key={key}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
      <section class="day-details" aria-live="polite" aria-labelledby="day-details-title">
        <h2 id="day-details-title">{t(lang, "dayDetails")}</h2>
        {selectedDate && selectedDateValue ? (
          <>
            <strong class="day-details-date">
              {selectedDateValue.toLocaleDateString(lang, { dateStyle: "full" })}
            </strong>
            <dl>
              <div>
                <dt>{t(lang, "dayStatus")}</dt>
                <dd>
                  {t(
                    lang,
                    STATUS_LABELS[getCalendarStatus(selectedDay, selectedDate, todayKey, policy)],
                  )}
                </dd>
              </div>
              <div>
                <dt>{t(lang, "recordedHours")}</dt>
                <dd>{selectedSeconds === null ? "—" : formatDuration(selectedSeconds, lang)}</dd>
              </div>
              <div>
                <dt>{t(lang, "attendanceRequests")}</dt>
                <dd>
                  {selectedDay
                    ? t(lang, isAttendanceRequest(selectedDay.approvalInfo) ? "yes" : "no")
                    : "—"}
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p>{t(lang, "selectCalendarDay")}</p>
        )}
      </section>
      <div class="calendar-legend">
        {(Object.keys(STATUS_LABELS) as CalendarStatus[]).map((status) => (
          <span key={status}>
            <i class={`calendar-swatch ${status}`} aria-hidden="true" />
            {t(lang, STATUS_LABELS[status])}
          </span>
        ))}
        <span>
          <i class="calendar-swatch today" aria-hidden="true" />
          {t(lang, "today")}
        </span>
      </div>
    </>
  );
}

function datesFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year!, month! - 1, day!);
}
