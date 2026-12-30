import { useEffect, useRef, useState } from "preact/hooks";
import {
  DEFAULT_POLICY,
  mergePolicy,
  getPayrollCycleAtOffset,
  getActiveWorkday,
  offsetTargets,
  workedTargets,
  isAttendanceRequest,
  formatLocalDate,
  isOpenWorkday,
  type Policy,
} from "../../utils/policy";
import type { AttendanceData, DayRecord } from "../../types/attendance";
import {
  DEFAULT_LANGUAGE,
  formatDuration,
  formatFreshness,
  nextLanguage,
  normalizeLanguage,
  t,
  type Language,
} from "../../utils/i18n";
import { applyAppearance } from "../../utils/themes";
import { translateError } from "../../utils/translate-error";
import { CycleCalendar } from "./CycleCalendar";
import { DailyChart } from "./DailyChart";
import { PopupHeader } from "./PopupHeader";
import { LeaveView } from "./LeaveView";
import type { LeaveData } from "../../types/leave";
import { comparableCycleEnd, quotaRemaining } from "../../utils/insights";
import { CycleComparison } from "./CycleComparison";
import { assertLeaveRefreshResponse } from "../../utils/leave-refresh";
import { RECORD_CACHE_KEYS } from "../../utils/cache";

const STALE_MS = 5 * 60 * 1000;

interface CacheState {
  loaded: boolean;
  attendanceData: AttendanceData | null;
  leaveData: LeaveData | null;
  leavePortalId: string | null;
  leaveLastSuccessAt: number | null;
  leaveLastError: { at: number; message: string; portalId?: string } | null;
  archivedMonths: Record<string, Record<string, DayRecord>>;
  lastSuccessAt: number | null;
  lastError: { at: number; message: string } | null;
  portalId: string;
  zohoSignedIn: boolean;
  policy: Policy;
  lang: Language;
  activeTab: "attendance" | "calendar" | "leave";
  theme: "light" | "dark";
  scheme: string;
  customScheme: unknown;
}

export function App() {
  const [state, setState] = useState<CacheState>({
    loaded: false,
    attendanceData: null,
    leaveData: null,
    leavePortalId: null,
    leaveLastSuccessAt: null,
    leaveLastError: null,
    archivedMonths: {},
    lastSuccessAt: null,
    lastError: null,
    portalId: "",
    zohoSignedIn: false,
    policy: DEFAULT_POLICY,
    lang: DEFAULT_LANGUAGE,
    activeTab: "attendance",
    theme: "light",
    scheme: "Gruvbox",
    customScheme: null,
  });
  const [now, setNow] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingLeave, setRefreshingLeave] = useState(false);
  const [cycleOffset, setCycleOffset] = useState(0);
  const [failedArchives, setFailedArchives] = useState<Set<number>>(new Set());
  const pendingArchives = useRef(new Set<number>());

  useEffect(() => {
    document.documentElement.lang = state.lang;
    document.title = t(state.lang, "attendance");
  }, [state.lang]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function load() {
      const [settings, cache] = await Promise.all([
        browser.storage.local.get([
          "portalId",
          "zohoSignedIn",
          "policy",
          "lang",
          "activeTab",
          "theme",
          "scheme",
          "customScheme",
        ]),
        browser.storage.session.get(RECORD_CACHE_KEYS),
      ]);
      const stored = { ...settings, ...cache };
      if (!mounted) return;
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const theme =
        stored.theme === "light" || stored.theme === "dark"
          ? stored.theme
          : systemDark
            ? "dark"
            : "light";
      const next: CacheState = {
        loaded: true,
        attendanceData: (stored.attendanceData as AttendanceData) ?? null,
        leaveData: (stored.leaveData as LeaveData) ?? null,
        leavePortalId: typeof stored.leavePortalId === "string" ? stored.leavePortalId : null,
        leaveLastSuccessAt:
          typeof stored.leaveLastSuccessAt === "number" ? stored.leaveLastSuccessAt : null,
        leaveLastError: (stored.leaveLastError as CacheState["leaveLastError"]) ?? null,
        archivedMonths: (stored.archivedMonths as CacheState["archivedMonths"]) ?? {},
        lastSuccessAt: typeof stored.lastSuccessAt === "number" ? stored.lastSuccessAt : null,
        lastError: (stored.lastError as CacheState["lastError"]) ?? null,
        portalId: typeof stored.portalId === "string" ? stored.portalId : "",
        zohoSignedIn: stored.zohoSignedIn === true,
        policy: mergePolicy(stored.policy),
        lang: normalizeLanguage(stored.lang),
        activeTab:
          stored.activeTab === "calendar" || stored.activeTab === "leave"
            ? stored.activeTab
            : "attendance",
        theme,
        scheme: typeof stored.scheme === "string" ? stored.scheme : "Gruvbox",
        customScheme: stored.customScheme ?? null,
      };
      setState(next);
      applyAppearance(document.documentElement, next.theme, next.scheme, next.customScheme);
      if (!next.lastSuccessAt || Date.now() - next.lastSuccessAt > STALE_MS) triggerRefresh();
    }
    void load();

    const onChange = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === "session") {
        if (!RECORD_CACHE_KEYS.some((key) => key in changes)) return;
        setState((prev) => ({
          ...prev,
          attendanceData: changes.attendanceData
            ? ((changes.attendanceData.newValue as AttendanceData | undefined) ?? null)
            : prev.attendanceData,
          leaveData: changes.leaveData
            ? ((changes.leaveData.newValue as LeaveData | undefined) ?? null)
            : prev.leaveData,
          leavePortalId: changes.leavePortalId
            ? typeof changes.leavePortalId.newValue === "string"
              ? changes.leavePortalId.newValue
              : null
            : prev.leavePortalId,
          leaveLastSuccessAt: changes.leaveLastSuccessAt
            ? typeof changes.leaveLastSuccessAt.newValue === "number"
              ? changes.leaveLastSuccessAt.newValue
              : null
            : prev.leaveLastSuccessAt,
          leaveLastError: changes.leaveLastError
            ? ((changes.leaveLastError.newValue as CacheState["leaveLastError"]) ?? null)
            : prev.leaveLastError,
          archivedMonths: changes.archivedMonths
            ? ((changes.archivedMonths.newValue as CacheState["archivedMonths"]) ?? {})
            : prev.archivedMonths,
          lastSuccessAt: changes.lastSuccessAt
            ? typeof changes.lastSuccessAt.newValue === "number"
              ? changes.lastSuccessAt.newValue
              : null
            : prev.lastSuccessAt,
          lastError: changes.lastError
            ? ((changes.lastError.newValue as CacheState["lastError"]) ?? null)
            : prev.lastError,
        }));
        return;
      }
      if (area !== "local") return;
      setState((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(changes) as (keyof CacheState)[]) {
          if (key in prev && !RECORD_CACHE_KEYS.includes(key))
            (next as unknown as Record<string, unknown>)[key] = changes[key]?.newValue;
        }
        if (changes.portalId)
          next.portalId =
            typeof changes.portalId.newValue === "string" ? changes.portalId.newValue : "";
        if (changes.zohoSignedIn) next.zohoSignedIn = changes.zohoSignedIn.newValue === true;
        if (changes.policy) next.policy = mergePolicy(changes.policy.newValue);
        if (changes.lang) next.lang = normalizeLanguage(changes.lang.newValue);
        if (changes.activeTab)
          next.activeTab =
            changes.activeTab.newValue === "calendar" || changes.activeTab.newValue === "leave"
              ? changes.activeTab.newValue
              : "attendance";
        if (changes.theme) next.theme = changes.theme.newValue === "dark" ? "dark" : "light";
        applyAppearance(document.documentElement, next.theme, next.scheme, next.customScheme);
        return next;
      });
    };
    browser.storage.onChanged.addListener(onChange);
    return () => {
      mounted = false;
      browser.storage.onChanged.removeListener(onChange);
    };
  }, []);

  function triggerRefresh() {
    setFailedArchives(new Set());
    setRefreshing(true);
    browser.runtime
      .sendMessage({ action: "updateAttendance" })
      .catch(() =>
        setState((prev) => ({
          ...prev,
          lastError: { at: Date.now(), message: "Unknown refresh error" },
        })),
      )
      .finally(() => setRefreshing(false));
  }

  function triggerLeaveRefresh() {
    const portalId = state.portalId;
    setRefreshingLeave(true);
    browser.runtime
      .sendMessage({ action: "updateLeave" })
      .then(assertLeaveRefreshResponse)
      .catch((error: unknown) =>
        setState((prev) => ({
          ...prev,
          leaveLastError: {
            at: Date.now(),
            message: error instanceof Error ? error.message : "Unknown leave refresh error",
            portalId,
          },
        })),
      )
      .finally(() => setRefreshingLeave(false));
  }

  useEffect(() => {
    if (
      state.loaded &&
      state.activeTab === "leave" &&
      (state.leavePortalId !== state.portalId ||
        !state.leaveLastSuccessAt ||
        Date.now() - state.leaveLastSuccessAt > STALE_MS)
    ) {
      triggerLeaveRefresh();
    }
  }, [state.loaded, state.activeTab, state.portalId]);

  function toggleLanguage() {
    void browser.storage.local.set({ lang: nextLanguage(state.lang) });
  }

  function toggleTheme() {
    void browser.storage.local.set({ theme: state.theme === "dark" ? "light" : "dark" });
  }

  function setActiveTab(activeTab: "attendance" | "calendar" | "leave") {
    if (activeTab === "attendance") setCycleOffset(0);
    void browser.storage.local.set({ activeTab });
  }

  const today = new Date(now);
  const active = getActiveWorkday(state.attendanceData, today, state.policy);
  const todayKey = formatLocalDate(today);
  const offset = active ? offsetTargets(active.checkin, state.policy) : null;
  const worked =
    active && state.attendanceData
      ? workedTargets(state.attendanceData, todayKey, active.checkin, today, state.policy)
      : null;
  const targets = state.policy.targetMode === "worked" && worked?.open ? worked : offset;

  const cycle = getPayrollCycleAtOffset(today, state.policy, cycleOffset);
  const previousCycle = getPayrollCycleAtOffset(today, state.policy, cycleOffset + 1);
  const comparisonEnd = comparableCycleEnd(
    cycle.start,
    today,
    previousCycle.start,
    previousCycle.end,
  );
  const days: DayRecord[] = [];
  const calendarDays: DayRecord[] = [];
  const monthKeys = new Set<string>();
  for (let d = new Date(cycle.start); d <= cycle.end; d.setDate(d.getDate() + 1)) {
    const key = formatLocalDate(d);
    monthKeys.add(key.slice(0, 7));
  }
  if (state.activeTab === "attendance") {
    for (let d = new Date(previousCycle.start); d <= comparisonEnd; d.setDate(d.getDate() + 1)) {
      monthKeys.add(formatLocalDate(d).slice(0, 7));
    }
  }
  const loadedMonths = new Set(Object.keys(state.archivedMonths));
  if (state.attendanceData && state.lastSuccessAt) {
    const refreshed = new Date(state.lastSuccessAt);
    for (let offset = 0; offset <= 1; offset++) {
      loadedMonths.add(
        formatLocalDate(new Date(refreshed.getFullYear(), refreshed.getMonth() - offset, 1)).slice(
          0,
          7,
        ),
      );
    }
  }
  const monthList = [...monthKeys].sort().join(",");

  useEffect(() => {
    if (!state.loaded || state.activeTab === "leave") return;
    for (const key of monthKeys) {
      if (key >= `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`)
        continue;
      if (loadedMonths.has(key)) continue;
      const [year, month] = key.split("-").map(Number);
      if (year === undefined || month === undefined) continue;
      const monthsAgo = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month;
      if (
        monthsAgo < 1 ||
        monthsAgo > 24 ||
        failedArchives.has(monthsAgo) ||
        pendingArchives.current.has(monthsAgo)
      )
        continue;
      pendingArchives.current.add(monthsAgo);
      browser.runtime
        .sendMessage({ action: "fetchArchiveMonth", monthsAgo })
        .then((response: { ok?: boolean }) => {
          if (!response?.ok) setFailedArchives((prev) => new Set(prev).add(monthsAgo));
        })
        .catch(() => setFailedArchives((prev) => new Set(prev).add(monthsAgo)))
        .finally(() => pendingArchives.current.delete(monthsAgo));
    }
  }, [
    monthList,
    todayKey,
    state.loaded,
    state.activeTab,
    state.archivedMonths,
    state.lastSuccessAt,
    failedArchives,
  ]);

  const dataByDate = new Map<string, DayRecord>();
  for (const month of Object.values(state.archivedMonths)) {
    for (const [key, day] of Object.entries(month)) dataByDate.set(key, day);
  }
  if (state.attendanceData?.dayList) {
    for (const [key, day] of Object.entries(state.attendanceData.dayList)) dataByDate.set(key, day);
  }

  for (let d = new Date(cycle.start); d <= cycle.end; d.setDate(d.getDate() + 1)) {
    const key = formatLocalDate(d);
    const day = dataByDate.get(key);
    days.push(day ?? { orgdate: key });
    if (day) calendarDays.push({ ...day, orgdate: key });
  }
  const currentComparison: DayRecord[] = [];
  const previousComparison: DayRecord[] = [];
  const comparisonMonths = new Set<string>();
  const collectComparison = (start: Date, end: Date, result: DayRecord[]) => {
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = formatLocalDate(d);
      comparisonMonths.add(key.slice(0, 7));
      const day = dataByDate.get(key);
      if (day) result.push(day);
    }
  };
  collectComparison(cycle.start, today, currentComparison);
  collectComparison(previousCycle.start, comparisonEnd, previousComparison);
  const missingComparisonMonths = [...comparisonMonths].filter((month) => !loadedMonths.has(month));
  const comparisonFailed = missingComparisonMonths.some((key) => {
    const [year, month] = key.split("-").map(Number);
    return (
      year !== undefined &&
      month !== undefined &&
      failedArchives.has((today.getFullYear() - year) * 12 + today.getMonth() + 1 - month)
    );
  });
  const missingCurrentMonth = missingComparisonMonths.some((key) => key >= todayKey.slice(0, 7));
  const comparisonStatus =
    missingComparisonMonths.length === 0
      ? "ready"
      : comparisonFailed || ((!state.lastSuccessAt || missingCurrentMonth) && !refreshing)
        ? "unavailable"
        : "loading";

  const fullSeconds = state.policy.fullDayHours * 3600;
  const shortSeconds = state.policy.shortDayHours * 3600;
  let sixEight = 0;
  let requests = 0;
  let violations = 0;
  let leave = 0;
  let absences = 0;
  let balance = 0;
  let recorded = 0;
  for (const day of days) {
    const seconds = typeof day.tsecs === "number" && Number.isFinite(day.tsecs) ? day.tsecs : 0;
    if (seconds > 0) {
      recorded++;
      balance += seconds - fullSeconds;
      if (seconds >= shortSeconds && seconds < fullSeconds) sixEight++;
      if (seconds > 0 && seconds < shortSeconds) violations++;
    }
    if (isAttendanceRequest(day.approvalInfo)) requests++;
    if (typeof day.leaveDaysTaken === "number" && Number.isFinite(day.leaveDaysTaken))
      leave += day.leaveDaysTaken;
    if (day.status === "Absent") absences++;
  }

  const lang = state.lang;
  const stale = state.lastSuccessAt
    ? Date.now() - state.lastSuccessAt >= state.policy.staleAfterMinutes * 60_000
    : false;
  const newerError =
    state.lastError && (!state.lastSuccessAt || state.lastError.at > state.lastSuccessAt);

  return (
    <main class="popup-root">
      <PopupHeader
        lang={lang}
        theme={state.theme}
        freshness={`${formatFreshness(state.lastSuccessAt, now, lang)}${stale ? ` · ${t(lang, "stale")}` : ""}`}
        refreshing={refreshing}
        onLanguage={toggleLanguage}
        onTheme={toggleTheme}
        onRefresh={triggerRefresh}
        onSettings={() => {
          void browser.runtime.openOptionsPage();
        }}
      />
      {!state.portalId && (
        <div class="alert-banner">
          {t(lang, "portalMissing")}{" "}
          <button type="button" onClick={() => browser.runtime.openOptionsPage()}>
            {t(lang, "openOptions")}
          </button>
        </div>
      )}
      {!state.zohoSignedIn && (
        <div class="alert-banner">
          {t(lang, "signIn")}:{" "}
          <a href="https://people.zoho.com" target="_blank" rel="noreferrer">
            Zoho People
          </a>
        </div>
      )}
      {newerError && (
        <div class="alert-banner error">{translateError(lang, state.lastError!.message)}</div>
      )}
      {stale && !newerError && (
        <div class="alert-banner">
          {t(lang, "stale")}{" "}
          <button type="button" onClick={triggerRefresh}>
            {t(lang, "refresh")}
          </button>
        </div>
      )}

      <nav class="tabs">
        <button
          class={state.activeTab === "attendance" ? "active" : ""}
          onClick={() => setActiveTab("attendance")}
        >
          {t(lang, "attendance")}
        </button>
        <button
          class={state.activeTab === "calendar" ? "active" : ""}
          onClick={() => setActiveTab("calendar")}
        >
          {t(lang, "calendar")}
        </button>
        <button
          class={state.activeTab === "leave" ? "active" : ""}
          onClick={() => setActiveTab("leave")}
        >
          {t(lang, "leave")}
        </button>
      </nav>

      {!state.loaded ? null : state.activeTab === "attendance" ? (
        <>
          <section class="today-card">
            {!active || !targets ? (
              <div class="empty-state">
                <strong>{t(lang, "noRecord")}</strong>
                <span>{t(lang, "refreshForToday")}</span>
                <a href="https://people.zoho.com" target="_blank" rel="noreferrer">
                  {t(lang, "openZoho")}
                </a>
              </div>
            ) : (
              <>
                <div class="today-meta">
                  <div>
                    <span>
                      {active.isFromYesterday ? `${t(lang, "yesterday")} · ` : ""}
                      {t(lang, "checkIn")}
                    </span>
                    <strong>
                      {active.checkin.toLocaleTimeString(lang, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </strong>
                  </div>
                  <div>
                    <span>{t(lang, "fullTime")}</span>
                    <strong>
                      {targets.fullTime.toLocaleTimeString(lang, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </strong>
                  </div>
                </div>
                <Countdown
                  target={targets.fullTime}
                  now={now}
                  threshold={state.policy.lateEveningThresholdMinutes}
                  lang={lang}
                  primary
                />
                {targets.fullTime.getTime() <= now &&
                  state.attendanceData &&
                  isOpenWorkday(state.attendanceData, formatLocalDate(active.checkin), today) && (
                    <p class="checkout-ready">
                      {t(lang, "checkoutReady")}{" "}
                      <a href="https://people.zoho.com" target="_blank" rel="noreferrer">
                        {t(lang, "openZoho")}
                      </a>
                    </p>
                  )}
                {worked && state.policy.targetMode === "worked" && (
                  <p class="diagnostic">
                    {t(lang, worked.open ? "worked" : "checkedOut")}
                    {worked.open
                      ? ` ${formatDuration(worked.workedMs / 1000, lang)} · ${t(lang, "fullTime")} ${worked.fullTime.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`
                      : ""}
                  </p>
                )}
                <div class="progress">
                  <div
                    style={`width:${Math.min(100, Math.max(0, ((now - active.checkin.getTime()) / (targets.fullTime.getTime() - active.checkin.getTime())) * 100))}%`}
                  />
                  <span
                    class="part-marker"
                    style={`left:${Math.min(100, Math.max(0, ((targets.partTime.getTime() - active.checkin.getTime()) / (targets.fullTime.getTime() - active.checkin.getTime())) * 100))}%`}
                  />
                </div>
                <div class="gate-secondary">
                  <span>{t(lang, "partTime")}</span>
                  <strong>
                    {targets.partTime.toLocaleTimeString(lang, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </strong>
                  <Countdown
                    target={targets.partTime}
                    now={now}
                    threshold={state.policy.lateEveningThresholdMinutes}
                    lang={lang}
                  />
                </div>
              </>
            )}
          </section>
          <section class="cycle-summary">
            <div class="section-head">
              <h2>{t(lang, "cycleQuotas")}</h2>
              <span>
                {cycle.start.getDate()} – {cycle.end.getDate()}
              </span>
            </div>
            <p class="summary-hint">{t(lang, "availableRecordsHint")}</p>
            <Quota
              lang={lang}
              label={t(lang, "shortDayRange", {
                min: state.policy.shortDayHours,
                max: state.policy.fullDayHours,
              })}
              count={sixEight}
              quota={state.policy.sixEightQuota}
              kind="normal"
            />
            <Quota
              lang={lang}
              label={t(lang, "attendanceRequests")}
              count={requests}
              quota={state.policy.attendanceRequestQuota}
              kind="normal"
            />
            <Quota
              lang={lang}
              label={t(lang, "underHours", { hours: state.policy.shortDayHours })}
              count={violations}
              quota={state.policy.violationsQuota}
              kind="violation"
            />
            <div class="stats">
              <div>
                <span>{t(lang, "leave")}</span>
                <strong>{t(lang, "dayCount", { count: leave })}</strong>
              </div>
              <div>
                <span>{t(lang, "absent")}</span>
                <strong>{t(lang, "dayCount", { count: absences })}</strong>
              </div>
              <div>
                <span>{t(lang, "balance")}</span>
                <strong>{recorded ? formatDuration(balance, lang) : "—"}</strong>
              </div>
            </div>
          </section>
          <CycleComparison
            current={currentComparison}
            previous={previousComparison}
            status={comparisonStatus}
            lang={lang}
            onRetry={triggerRefresh}
          />
          <DailyChart days={days} policy={state.policy} lang={lang} />
        </>
      ) : state.activeTab === "calendar" ? (
        <section class="calendar-section">
          <div class="calendar-nav">
            <button
              type="button"
              aria-label={t(lang, "previousCycle")}
              disabled={cycleOffset >= 12}
              onClick={() => setCycleOffset((v) => Math.min(12, v + 1))}
            >
              ‹
            </button>
            <strong>
              {cycle.start.toLocaleDateString(lang, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}{" "}
              –{" "}
              {cycle.end.toLocaleDateString(lang, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </strong>
            <button
              type="button"
              aria-label={t(lang, "nextCycle")}
              disabled={cycleOffset === 0}
              onClick={() => setCycleOffset((v) => Math.max(0, v - 1))}
            >
              ›
            </button>
          </div>
          <CycleCalendar
            key={formatLocalDate(cycle.start)}
            cycleStart={cycle.start}
            cycleEnd={cycle.end}
            days={calendarDays}
            policy={state.policy}
            todayKey={todayKey}
            lang={lang}
          />
        </section>
      ) : (
        <LeaveView
          data={state.leavePortalId === state.portalId ? state.leaveData : null}
          lastSuccessAt={state.leavePortalId === state.portalId ? state.leaveLastSuccessAt : null}
          error={state.leaveLastError?.portalId === state.portalId ? state.leaveLastError : null}
          refreshing={refreshingLeave}
          now={now}
          lang={lang}
          onRefresh={triggerLeaveRefresh}
        />
      )}
    </main>
  );
}
function Countdown({
  target,
  now,
  threshold,
  lang,
  primary = false,
}: {
  target: Date;
  now: number;
  threshold: number;
  lang: Language;
  primary?: boolean;
}) {
  const remaining = target.getTime() - now;
  const total = Math.max(0, Math.floor(remaining / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const late = target.getHours() * 60 + target.getMinutes() >= threshold;
  const cls =
    remaining <= 0 ? (late ? "time-late" : "time-completed") : late ? "time-late" : "time-active";
  const text =
    remaining <= 0
      ? t(lang, "completed")
      : t(lang, "timeLeft", {
          time: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`,
        });
  return (
    <div class={`live-countdown ${cls} ${primary ? "primary" : ""}`}>
      <span>{text}</span>
    </div>
  );
}

function Quota({
  lang,
  label,
  count,
  quota,
  kind,
}: {
  lang: Language;
  label: string;
  count: number;
  quota: number;
  kind: "normal" | "violation";
}) {
  const slots = Math.max(quota, count);
  const alert = count > quota;
  const warning = kind === "normal" && count === quota;
  const forecast = quotaRemaining(count, quota);
  return (
    <div class={`quota ${alert || warning ? "quota-warn" : ""}`}>
      <span class="quota-name">{label}</span>
      <div class="slots" aria-label={t(lang, "quotaCount", { count, quota })}>
        {Array.from({ length: slots }, (_, i) => (
          <span class={`cb-slot ${i < count ? (i >= quota ? "over" : "checked") : ""}`} key={i}>
            ✓
          </span>
        ))}
      </div>
      <span class="quota-detail">
        {t(lang, "quotaCount", { count, quota })} ·{" "}
        {forecast.over
          ? t(lang, "quotaOver", { count: forecast.over })
          : t(lang, "quotaRemaining", { count: forecast.remaining })}
      </span>
    </div>
  );
}
