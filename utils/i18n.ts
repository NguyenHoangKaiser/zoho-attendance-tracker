import { en } from "./locales/en.ts";
import { vi } from "./locales/vi.ts";

export const LOCALES = {
  en: { name: "English", label: "EN", messages: en },
  vi: { name: "Tiếng Việt", label: "VI", messages: vi },
} as const;

export type Language = keyof typeof LOCALES;
export type TranslationKey = keyof typeof en;

type Placeholders<S extends string> = S extends `${string}{${infer Name}}${infer Rest}`
  ? Name | Placeholders<Rest>
  : never;
type TranslationArgs<K extends TranslationKey> = [Placeholders<(typeof en)[K]>] extends [never]
  ? []
  : [values: Record<Placeholders<(typeof en)[K]>, string | number>];

export const DEFAULT_LANGUAGE: Language = "en";
export const LANGUAGES: readonly Language[] = Object.keys(LOCALES) as Language[];
const relativeTimeFormatters = new Map<Language, Intl.RelativeTimeFormat>();

export function normalizeLanguage(value: unknown): Language {
  if (typeof value !== "string") return DEFAULT_LANGUAGE;
  const normalized = value.toLowerCase().replace(/_/g, "-");
  const exact = LANGUAGES.find((language) => language.toLowerCase() === normalized);
  if (exact) return exact;
  const base = normalized.split("-")[0]!;
  return LANGUAGES.find((language) => language.toLowerCase() === base) ?? DEFAULT_LANGUAGE;
}

export function nextLanguage(lang: Language): Language {
  return LANGUAGES[(LANGUAGES.indexOf(lang) + 1) % LANGUAGES.length]!;
}

export function t<K extends TranslationKey>(
  lang: Language,
  key: K,
  ...args: TranslationArgs<K>
): string {
  const message: string = LOCALES[lang].messages[key];
  const values: Record<string, string | number> = args[0] ?? {};
  return message.replace(/\{(\w+)\}/g, (_placeholder, name: string) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(`Missing translation parameter "${name}" for "${key}" (${lang}).`);
    }
    return String(values[name]);
  });
}

export function formatFreshness(timestamp: number | null, now: number, lang: Language): string {
  if (!timestamp) return t(lang, "neverUpdated");
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return t(lang, "justNow");
  let formatter = relativeTimeFormatters.get(lang);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(lang, { style: "short", numeric: "always" });
    relativeTimeFormatters.set(lang, formatter);
  }
  if (minutes < 60) return formatter.format(-minutes, "minute");
  if (minutes < 1440) return formatter.format(-Math.floor(minutes / 60), "hour");
  return formatter.format(-Math.floor(minutes / 1440), "day");
}

export function formatDuration(seconds: number, lang: Language): string {
  const sign = seconds < 0 ? "-" : "";
  const total = Math.abs(Math.round(seconds / 60));
  return (
    sign +
    t(lang, "duration", {
      hours: Math.floor(total / 60),
      minutes: total % 60,
    })
  );
}
