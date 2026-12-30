import { useEffect, useRef, useState } from "preact/hooks";
import type { JSX } from "preact";
import {
  DEFAULT_POLICY,
  mergePolicy,
  normalizeKeywords,
  type Policy,
  type TargetMode,
} from "../../utils/policy";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LOCALES,
  normalizeLanguage,
  t,
  type Language,
  type TranslationKey,
} from "../../utils/i18n";
import { applyAppearance, SCHEMES, type SchemeColors } from "../../utils/themes";
import { DEFAULT_REMINDERS, mergeReminders, type ReminderSettings } from "../../utils/reminders";

type NumericPolicyKey = { [K in keyof Policy]: Policy[K] extends number ? K : never }[keyof Policy];

const TARGET_FIELDS = [
  { key: "earlyPartTimeMinutes", label: "partNormal" },
  { key: "earlyFullTimeMinutes", label: "fullNormal" },
  { key: "latePartTimeMinutes", label: "partLate" },
  { key: "lateFullTimeMinutes", label: "fullLate" },
] as const satisfies readonly { key: NumericPolicyKey; label: TranslationKey }[];

const COLOR_LABELS = {
  paper: "colorPaper",
  panel: "colorPanel",
  ink: "colorInk",
  red: "colorRed",
  green: "colorGreen",
  yellow: "colorYellow",
} as const satisfies Record<keyof SchemeColors, TranslationKey>;

export function OptionsApp() {
  const [policy, setPolicy] = useState<Policy>(DEFAULT_POLICY);
  const [holidayWords, setHolidayWords] = useState(DEFAULT_POLICY.holidayWords.join(", "));
  const [weekendWords, setWeekendWords] = useState(DEFAULT_POLICY.weekendWords.join(", "));
  const [portalId, setPortalId] = useState("");
  const portalDirty = useRef(false);
  const [lang, setLang] = useState<Language>(DEFAULT_LANGUAGE);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [scheme, setScheme] = useState("Gruvbox");
  const [customScheme, setCustomScheme] = useState<{ light: SchemeColors; dark: SchemeColors }>({
    light: { ...SCHEMES.Gruvbox!.light },
    dark: { ...SCHEMES.Gruvbox!.dark },
  });
  const [saved, setSaved] = useState(false);
  const [reminders, setReminders] = useState<ReminderSettings>(DEFAULT_REMINDERS);

  useEffect(() => {
    let portalChangedSinceLoad = false;
    const onStorageChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area !== "local" || !changes.portalId) return;
      portalChangedSinceLoad = true;
      if (!portalDirty.current)
        setPortalId(typeof changes.portalId.newValue === "string" ? changes.portalId.newValue : "");
    };
    browser.storage.onChanged.addListener(onStorageChanged);
    void browser.storage.local
      .get(["portalId", "policy", "lang", "theme", "scheme", "customScheme", "reminders"])
      .then((stored) => {
        if (!portalChangedSinceLoad && !portalDirty.current && typeof stored.portalId === "string")
          setPortalId(stored.portalId);
        const loadedPolicy = mergePolicy(stored.policy);
        setPolicy(loadedPolicy);
        setReminders(mergeReminders(stored.reminders));
        setHolidayWords(loadedPolicy.holidayWords.join(", "));
        setWeekendWords(loadedPolicy.weekendWords.join(", "));
        setLang(normalizeLanguage(stored.lang));
        setTheme(
          stored.theme === "dark"
            ? "dark"
            : stored.theme === "light"
              ? "light"
              : window.matchMedia("(prefers-color-scheme: dark)").matches
                ? "dark"
                : "light",
        );
        setScheme(typeof stored.scheme === "string" ? stored.scheme : "Gruvbox");
        if (stored.customScheme && typeof stored.customScheme === "object")
          setCustomScheme(stored.customScheme as { light: SchemeColors; dark: SchemeColors });
      });
    return () => browser.storage.onChanged.removeListener(onStorageChanged);
  }, []);

  useEffect(() => {
    applyAppearance(document.documentElement, theme, scheme, customScheme);
  }, [scheme, theme, customScheme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t(lang, "settingsTitle");
  }, [lang]);

  function setNumber(key: NumericPolicyKey, value: string, scale = 1) {
    const number = Number(value);
    if (Number.isFinite(number)) setPolicy((prev) => ({ ...prev, [key]: number * scale }));
  }

  async function save(event: Event) {
    event.preventDefault();
    const trimmed = portalId.trim();
    await browser.storage.local.set({
      ...(portalDirty.current && trimmed ? { portalId: trimmed } : {}),
      policy: mergePolicy({
        ...policy,
        holidayWords: normalizeKeywords(holidayWords),
        weekendWords: normalizeKeywords(weekendWords),
      }),
      lang,
      theme,
      scheme,
      customScheme,
      reminders: mergeReminders(reminders),
    });
    if (portalDirty.current && !trimmed) await browser.storage.local.remove("portalId");
    portalDirty.current = false;
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function reset() {
    portalDirty.current = false;
    setPortalId("");
    setReminders(mergeReminders(undefined));
    setPolicy({
      ...DEFAULT_POLICY,
      holidayWords: [...DEFAULT_POLICY.holidayWords],
      weekendWords: [...DEFAULT_POLICY.weekendWords],
    });
    setHolidayWords(DEFAULT_POLICY.holidayWords.join(", "));
    setWeekendWords(DEFAULT_POLICY.weekendWords.join(", "));
    setLang(DEFAULT_LANGUAGE);
    setTheme("light");
    setScheme("Gruvbox");
    setCustomScheme({ light: { ...SCHEMES.Gruvbox!.light }, dark: { ...SCHEMES.Gruvbox!.dark } });
    await browser.storage.local.remove([
      "portalId",
      "policy",
      "refreshMode",
      "lang",
      "theme",
      "scheme",
      "reminders",
    ]);
  }

  return (
    <main class="options-root">
      <h1>{t(lang, "settingsTitle")}</h1>
      <form onSubmit={save}>
        <fieldset>
          <legend>{t(lang, "appearance")}</legend>
          <Field label={t(lang, "language")}>
            <select
              value={lang}
              onChange={(e) => setLang(normalizeLanguage(e.currentTarget.value))}
            >
              {LANGUAGES.map((code) => (
                <option value={code} key={code}>
                  {LOCALES[code].name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t(lang, "mode")}>
            <select
              value={theme}
              onChange={(e) => setTheme(e.currentTarget.value === "dark" ? "dark" : "light")}
            >
              <option value="light">{t(lang, "light")}</option>
              <option value="dark">{t(lang, "dark")}</option>
            </select>
          </Field>
          <Field label={t(lang, "colorscheme")}>
            <select value={scheme} onChange={(e) => setScheme(e.currentTarget.value)}>
              {Object.keys(SCHEMES).map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
              <option value="custom">{t(lang, "custom")}</option>
            </select>
          </Field>
          {scheme === "custom" && (
            <div class="custom-scheme">
              {(["light", "dark"] as const).map((mode) =>
                (Object.keys(COLOR_LABELS) as (keyof SchemeColors)[]).map((key) => (
                  <label class="custom-field" key={`${mode}-${key}`}>
                    <span>
                      {t(lang, "colorField", {
                        mode: t(lang, mode),
                        color: t(lang, COLOR_LABELS[key]),
                      })}
                    </span>
                    <input
                      type="color"
                      value={customScheme[mode][key]}
                      onInput={(e) => {
                        const value = e.currentTarget.value;
                        setCustomScheme((prev) => ({
                          ...prev,
                          [mode]: { ...prev[mode], [key]: value },
                        }));
                      }}
                    />
                  </label>
                )),
              )}
            </div>
          )}
        </fieldset>
        <fieldset>
          <legend>{t(lang, "zohoPortal")}</legend>
          <Field label={t(lang, "portalId")} hint={t(lang, "portalIdHint")}>
            <input
              value={portalId}
              onInput={(e) => {
                portalDirty.current = true;
                setPortalId(e.currentTarget.value);
              }}
              spellcheck={false}
            />
          </Field>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "dataRefresh")}</legend>
          <p class="refresh-description">{t(lang, "automaticRefreshDescription")}</p>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "reminders")}</legend>
          <Field label={t(lang, "checkinReminder")}>
            <input
              type="checkbox"
              checked={reminders.checkinEnabled}
              onChange={(e) =>
                setReminders((prev) => ({ ...prev, checkinEnabled: e.currentTarget.checked }))
              }
            />
          </Field>
          <Field label={t(lang, "checkinReminderTime")}>
            <input
              type="time"
              value={reminders.checkinTime}
              onInput={(e) =>
                setReminders((prev) => ({ ...prev, checkinTime: e.currentTarget.value }))
              }
              required
            />
          </Field>
          <div class="reminder-days">
            <span>{t(lang, "checkinReminderDays")}</span>
            <div>
              {Array.from({ length: 7 }, (_, index) => {
                const day = (index + 1) % 7;
                const name = new Date(2024, 0, index + 1).toLocaleDateString(lang, {
                  weekday: "short",
                });
                return (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={reminders.checkinDays.includes(day)}
                      onChange={(e) =>
                        setReminders((prev) => ({
                          ...prev,
                          checkinDays: e.currentTarget.checked
                            ? [...prev.checkinDays, day]
                            : prev.checkinDays.filter((item) => item !== day),
                        }))
                      }
                    />
                    {name}
                  </label>
                );
              })}
            </div>
          </div>
          <Field label={t(lang, "checkoutReminder")}>
            <input
              type="checkbox"
              checked={reminders.checkoutEnabled}
              onChange={(e) =>
                setReminders((prev) => ({ ...prev, checkoutEnabled: e.currentTarget.checked }))
              }
            />
          </Field>
          <Field label={t(lang, "checkoutReminderLead")} hint={t(lang, "minutes")}>
            <input
              type="number"
              min="1"
              max="120"
              step="1"
              required
              value={reminders.checkoutLeadMinutes}
              onInput={(e) =>
                setReminders((prev) => ({
                  ...prev,
                  checkoutLeadMinutes: Number(e.currentTarget.value),
                }))
              }
            />
          </Field>
          <Field label={t(lang, "quietHours")} hint={t(lang, "quietHoursHint")}>
            <input
              type="checkbox"
              checked={reminders.quietEnabled}
              onChange={(e) =>
                setReminders((prev) => ({ ...prev, quietEnabled: e.currentTarget.checked }))
              }
            />
          </Field>
          <Field label={t(lang, "quietStart")}>
            <input
              type="time"
              value={reminders.quietStart}
              onInput={(e) =>
                setReminders((prev) => ({ ...prev, quietStart: e.currentTarget.value }))
              }
              required
            />
          </Field>
          <Field label={t(lang, "quietEnd")}>
            <input
              type="time"
              value={reminders.quietEnd}
              onInput={(e) =>
                setReminders((prev) => ({ ...prev, quietEnd: e.currentTarget.value }))
              }
              required
            />
          </Field>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "dayStatuses")}</legend>
          <Field label={t(lang, "holidayKeywords")}>
            <input value={holidayWords} onInput={(e) => setHolidayWords(e.currentTarget.value)} />
          </Field>
          <Field label={t(lang, "weekendKeywords")}>
            <input value={weekendWords} onInput={(e) => setWeekendWords(e.currentTarget.value)} />
          </Field>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "dayTargets")}</legend>
          {TARGET_FIELDS.map(({ key, label }) => (
            <Field label={t(lang, label)} key={key}>
              <input
                type="number"
                step=".25"
                min="1"
                max="16"
                value={policy[key] / 60}
                onInput={(e) => setNumber(key, e.currentTarget.value, 60)}
              />
            </Field>
          ))}
          <Field label={t(lang, "targetModel")}>
            <select
              value={policy.targetMode}
              onChange={(e) => {
                const targetMode: TargetMode =
                  e.currentTarget.value === "worked" ? "worked" : "offset";
                setPolicy((prev) => ({ ...prev, targetMode }));
              }}
            >
              <option value="offset">{t(lang, "offsetModel")}</option>
              <option value="worked">{t(lang, "workedModel")}</option>
            </select>
          </Field>
          <Field label={t(lang, "lateStart")}>
            <input
              type="time"
              value={minutesToTime(policy.lateStartAfterMinutes)}
              onInput={(e) =>
                setNumber("lateStartAfterMinutes", String(timeToMinutes(e.currentTarget.value)))
              }
            />
          </Field>
          <Field label={t(lang, "lateEvening")}>
            <input
              type="time"
              value={minutesToTime(policy.lateEveningThresholdMinutes)}
              onInput={(e) =>
                setNumber(
                  "lateEveningThresholdMinutes",
                  String(timeToMinutes(e.currentTarget.value)),
                )
              }
            />
          </Field>
        </fieldset>
        <fieldset>
          <legend>{t(lang, "cycleAndQuotas")}</legend>
          <Field label={t(lang, "cycleStart")}>
            <input
              type="number"
              min="1"
              max="28"
              value={policy.cycleStartDay}
              onInput={(e) => setNumber("cycleStartDay", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "fullDay")} hint={t(lang, "hoursWorked")}>
            <input
              type="number"
              step=".25"
              min="1"
              max="16"
              value={policy.fullDayHours}
              onInput={(e) => setNumber("fullDayHours", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "shortDayFloor")} hint={t(lang, "hoursWorked")}>
            <input
              type="number"
              step=".25"
              min="1"
              max="16"
              value={policy.shortDayHours}
              onInput={(e) => setNumber("shortDayHours", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "shortDaysAllowed")}>
            <input
              type="number"
              min="0"
              value={policy.sixEightQuota}
              onInput={(e) => setNumber("sixEightQuota", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "requestsAllowed")}>
            <input
              type="number"
              min="0"
              value={policy.attendanceRequestQuota}
              onInput={(e) => setNumber("attendanceRequestQuota", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "violationQuota")}>
            <input
              type="number"
              min="0"
              value={policy.violationsQuota}
              onInput={(e) => setNumber("violationsQuota", e.currentTarget.value)}
            />
          </Field>
          <Field label={t(lang, "staleAfter")} hint={t(lang, "minutes")}>
            <input
              type="number"
              min="5"
              value={policy.staleAfterMinutes}
              onInput={(e) => setNumber("staleAfterMinutes", e.currentTarget.value)}
            />
          </Field>
        </fieldset>
        <div class="actions">
          <button type="submit">{t(lang, "saveSettings")}</button>
          <button type="button" onClick={reset}>
            {t(lang, "resetSettings")}
          </button>
          {saved && <span role="status">{t(lang, "saved")}</span>}
        </div>
      </form>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: JSX.Element }) {
  return (
    <label class="field">
      <span>
        {label}
        {hint && <span class="hint">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function timeToMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
}
function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
