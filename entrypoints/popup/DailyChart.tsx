import { useState } from "preact/hooks";
import { formatDuration, t, type Language } from "../../utils/i18n";
import { parseIsoDate, type Policy } from "../../utils/policy";
import type { DayRecord } from "../../types/attendance";
import { weeklyTotals } from "../../utils/insights";
import { recordedSeconds } from "../../utils/calendar";

interface DailyChartProps {
  days: DayRecord[];
  policy: Policy;
  lang: Language;
}

export function DailyChart({ days, policy, lang }: DailyChartProps) {
  const [view, setView] = useState<"daily" | "weekly">("daily");
  const full = policy.fullDayHours * 3600;
  const short = policy.shortDayHours * 3600;
  const weeks = weeklyTotals(days);
  const maximumWeek = Math.max(1, ...weeks.map((week) => week.seconds));

  return (
    <section class="chart-section" aria-labelledby="chart-title">
      <div class="chart-heading">
        <h2 id="chart-title">{t(lang, view === "daily" ? "dailyHours" : "weeklyHours")}</h2>
        {view === "daily" && <span>{t(lang, "scrollChart")}</span>}
      </div>
      <div class="chart-switch" role="group" aria-label={t(lang, "chartView")}>
        <button type="button" aria-pressed={view === "daily"} onClick={() => setView("daily")}>
          {t(lang, "daily")}
        </button>
        <button type="button" aria-pressed={view === "weekly"} onClick={() => setView("weekly")}>
          {t(lang, "weekly")}
        </button>
      </div>
      {view === "daily" ? (
        <div class="chart-legend">
          <span>
            <i class="full" aria-hidden="true" />
            {t(lang, "fullDay")} ({t(lang, "atLeastHours", { hours: policy.fullDayHours })})
          </span>
          <span>
            <i class="short" aria-hidden="true" />
            {t(lang, "shortDay")} ({t(lang, "atLeastHours", { hours: policy.shortDayHours })})
          </span>
          <span>
            <i class="low" aria-hidden="true" />
            {t(lang, "lowDay")}
          </span>
        </div>
      ) : (
        <p class="chart-hint">{t(lang, "weeklyHint")}</p>
      )}
      <div
        class="chart-scroll"
        tabIndex={0}
        role="region"
        aria-label={t(lang, view === "daily" ? "dailyHours" : "weeklyHours")}
      >
        <div class="chart">
          {view === "daily"
            ? days.map((day) => {
                const available = recordedSeconds(day);
                const seconds = available ?? 0;
                const status =
                  seconds >= full
                    ? "full"
                    : seconds >= short
                      ? "short"
                      : seconds > 0
                        ? "low"
                        : "empty";
                const height = `${Math.min(100, full > 0 ? (seconds / full) * 100 : 0)}%`;
                const date = String(day.orgdate ?? "");
                const label = t(lang, "chartDayLabel", {
                  date,
                  duration: available === null ? t(lang, "noData") : formatDuration(seconds, lang),
                });
                return (
                  <div class="bar-column" title={label} aria-label={label} tabIndex={0} key={date}>
                    <span class={`bar ${status}`} style={{ height }} />
                    <span class="bar-label">{date.slice(-2)}</span>
                  </div>
                );
              })
            : weeks.map((week) => {
                const start = parseIsoDate(week.start)!;
                const end = parseIsoDate(week.end)!;
                const startLabel = start.toLocaleDateString(lang, {
                  day: "numeric",
                  month: "short",
                });
                const endLabel = end.toLocaleDateString(lang, { day: "numeric", month: "short" });
                const label = `${startLabel} – ${endLabel}: ${week.hasData ? formatDuration(week.seconds, lang) : t(lang, "noData")}`;
                return (
                  <div
                    class="bar-column weekly-column"
                    title={label}
                    aria-label={label}
                    tabIndex={0}
                    key={week.start}
                  >
                    <span
                      class={`bar ${week.hasData ? "weekly-bar" : "empty"}`}
                      style={{ height: `${(week.seconds / maximumWeek) * 100}%` }}
                    />
                    <span class="bar-label">{startLabel}</span>
                  </div>
                );
              })}
        </div>
      </div>
    </section>
  );
}
