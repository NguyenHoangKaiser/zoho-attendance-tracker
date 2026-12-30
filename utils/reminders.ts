export interface ReminderSettings {
  checkinEnabled: boolean;
  checkinTime: string;
  checkinDays: number[];
  checkoutEnabled: boolean;
  checkoutLeadMinutes: number;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  checkinEnabled: false,
  checkinTime: "09:30",
  checkinDays: [1, 2, 3, 4, 5],
  checkoutEnabled: false,
  checkoutLeadMinutes: 15,
  quietEnabled: true,
  quietStart: "22:00",
  quietEnd: "07:00",
};

function validTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function mergeReminders(value: unknown): ReminderSettings {
  const raw =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const days =
    Array.isArray(raw.checkinDays) &&
    raw.checkinDays.every(
      (day: unknown) => Number.isInteger(day) && typeof day === "number" && day >= 0 && day <= 6,
    )
      ? [...new Set(raw.checkinDays as number[])]
      : [...DEFAULT_REMINDERS.checkinDays];
  return {
    checkinEnabled: raw.checkinEnabled === true,
    checkinTime: validTime(raw.checkinTime) ? raw.checkinTime : DEFAULT_REMINDERS.checkinTime,
    checkinDays: days,
    checkoutEnabled: raw.checkoutEnabled === true,
    checkoutLeadMinutes:
      typeof raw.checkoutLeadMinutes === "number" &&
      Number.isInteger(raw.checkoutLeadMinutes) &&
      raw.checkoutLeadMinutes >= 1 &&
      raw.checkoutLeadMinutes <= 120
        ? raw.checkoutLeadMinutes
        : DEFAULT_REMINDERS.checkoutLeadMinutes,
    quietEnabled:
      typeof raw.quietEnabled === "boolean" ? raw.quietEnabled : DEFAULT_REMINDERS.quietEnabled,
    quietStart: validTime(raw.quietStart) ? raw.quietStart : DEFAULT_REMINDERS.quietStart,
    quietEnd: validTime(raw.quietEnd) ? raw.quietEnd : DEFAULT_REMINDERS.quietEnd,
  };
}

function minutes(value: string): number {
  const [hours, mins] = value.split(":").map(Number);
  return hours! * 60 + mins!;
}

export function isQuietTime(now: Date, settings: ReminderSettings): boolean {
  if (!settings.quietEnabled) return false;
  const start = minutes(settings.quietStart);
  const end = minutes(settings.quietEnd);
  const current = now.getHours() * 60 + now.getMinutes();
  if (start === end) return false;
  return start < end ? current >= start && current < end : current >= start || current < end;
}

export function nextCheckinReminder(now: Date, settings: ReminderSettings): Date | null {
  if (!settings.checkinEnabled || !settings.checkinDays.length) return null;
  const time = minutes(settings.checkinTime);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      Math.floor(time / 60),
      time % 60,
    );
    if (candidate > now && settings.checkinDays.includes(candidate.getDay())) return candidate;
  }
  return null;
}
