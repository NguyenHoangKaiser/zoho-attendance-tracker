import { formatLocalDate, parseIsoDate } from "../../utils/policy";
import { formatFreshness, t, type Language } from "../../utils/i18n";
import type { LeaveData } from "../../types/leave";
import { translateError } from "../../utils/translate-error";

interface LeaveViewProps {
  data: LeaveData | null;
  lastSuccessAt: number | null;
  error: { at: number; message: string } | null;
  refreshing: boolean;
  now: number;
  lang: Language;
  onRefresh: () => void;
}

export function LeaveView({
  data,
  lastSuccessAt,
  error,
  refreshing,
  now,
  lang,
  onRefresh,
}: LeaveViewProps) {
  const today = formatLocalDate(new Date(now));
  const upcoming = (data?.requests ?? [])
    .filter((request) => request.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from));
  const date = (value: string) =>
    parseIsoDate(value)!.toLocaleDateString(lang, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const unit = (value: string) => {
    const normalized = value.toLowerCase();
    return normalized === "day" || normalized === "days"
      ? t(lang, "leaveUnitDays")
      : normalized === "hour" || normalized === "hours"
        ? t(lang, "leaveUnitHours")
        : value;
  };
  const status = (value: string) => {
    switch (value.toLowerCase()) {
      case "approved":
        return t(lang, "leaveApproved");
      case "pending":
        return t(lang, "leavePending");
      case "cancelled":
      case "canceled":
        return t(lang, "leaveCancelled");
      case "rejected":
        return t(lang, "leaveRejected");
      default:
        return value;
    }
  };

  return (
    <section class="leave-section">
      <div class="section-head">
        <h2>{t(lang, "leaveBalances")}</h2>
        <span>{formatFreshness(lastSuccessAt, now, lang)}</span>
      </div>
      <button type="button" class="leave-refresh" onClick={onRefresh} disabled={refreshing}>
        {t(lang, refreshing ? "loadingLeave" : "refreshLeave")}
      </button>
      {error && (!lastSuccessAt || error.at > lastSuccessAt) && (
        <div class="alert-banner error" role="alert">
          {translateError(lang, error.message)}
        </div>
      )}
      {!data ? (
        <p>{t(lang, refreshing ? "loadingLeave" : "leaveUnavailable")}</p>
      ) : (
        <>
          {data.balances.length ? (
            <ul class="leave-list">
              {data.balances.map((balance, index) => (
                <li key={`${balance.name}-${index}`}>
                  <span>
                    {balance.name}
                    <small>
                      {t(lang, "leaveUsed", { count: balance.used, unit: unit(balance.unit) })}
                    </small>
                  </span>
                  <strong>
                    {t(lang, "leaveAvailable", {
                      count: balance.available,
                      unit: unit(balance.unit),
                    })}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t(lang, "noLeaveBalances")}</p>
          )}
          <div class="section-head leave-heading">
            <h2>{t(lang, "upcomingLeave")}</h2>
          </div>
          {upcoming.length ? (
            <ul class="leave-list">
              {upcoming.map((request, index) => (
                <li key={`${request.from}-${request.type}-${index}`}>
                  <span>
                    {request.type}
                    <small>
                      {date(request.from)}
                      {request.from !== request.to ? ` – ${date(request.to)}` : ""}
                    </small>
                  </span>
                  <strong>{status(request.status)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t(lang, "noUpcomingLeave")}</p>
          )}
        </>
      )}
    </section>
  );
}
