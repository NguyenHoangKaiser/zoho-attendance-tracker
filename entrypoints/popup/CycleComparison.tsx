import { summarizeCalendar } from "../../utils/calendar";
import { formatDuration, t, type Language } from "../../utils/i18n";
import type { DayRecord } from "../../types/attendance";

interface CycleComparisonProps {
  current: DayRecord[];
  previous: DayRecord[];
  status: "loading" | "unavailable" | "ready";
  lang: Language;
  onRetry: () => void;
}

export function CycleComparison({
  current,
  previous,
  status,
  lang,
  onRetry,
}: CycleComparisonProps) {
  const currentStats = summarizeCalendar(current);
  const previousStats = summarizeCalendar(previous);
  const duration = (stats: ReturnType<typeof summarizeCalendar>) =>
    stats.hoursAvailable ? formatDuration(stats.totalSeconds, lang) : "—";
  const worked = (stats: ReturnType<typeof summarizeCalendar>) =>
    stats.hoursAvailable ? stats.recordedDays : "—";
  return (
    <section class="comparison">
      <div class="section-head">
        <h2>{t(lang, "cycleComparison")}</h2>
      </div>
      <p>{t(lang, "previousSamePeriod")}</p>
      {status === "loading" ? (
        <p>{t(lang, "comparisonLoading")}</p>
      ) : status === "unavailable" ? (
        <p>
          {t(lang, "comparisonUnavailable")}{" "}
          <button type="button" onClick={onRetry}>
            {t(lang, "refresh")}
          </button>
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col"></th>
              <th scope="col">{t(lang, "currentCycle")}</th>
              <th scope="col">{t(lang, "previousCycleLabel")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t(lang, "totalRecorded")}</th>
              <td>{duration(currentStats)}</td>
              <td>{duration(previousStats)}</td>
            </tr>
            <tr>
              <th scope="row">{t(lang, "recordedDays")}</th>
              <td>{worked(currentStats)}</td>
              <td>{worked(previousStats)}</td>
            </tr>
            <tr>
              <th scope="row">{t(lang, "attendanceRequests")}</th>
              <td>{current.length ? currentStats.requests : "—"}</td>
              <td>{previous.length ? previousStats.requests : "—"}</td>
            </tr>
          </tbody>
        </table>
      )}
      <p>{t(lang, "availableRecordsHint")}</p>
    </section>
  );
}
