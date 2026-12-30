import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LOCALES,
  formatDuration,
  formatFreshness,
  nextLanguage,
  normalizeLanguage,
  t,
} from "../utils/i18n.ts";
import { translateError } from "../utils/translate-error.ts";

test("locale dictionaries have the same keys and interpolation placeholders", () => {
  const reference = LOCALES[DEFAULT_LANGUAGE].messages;
  const placeholders = (message) =>
    [...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const language of LANGUAGES) {
    const messages = LOCALES[language].messages;
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(reference).sort(), language);
    for (const key of Object.keys(reference)) {
      assert.deepEqual(
        placeholders(messages[key]),
        placeholders(reference[key]),
        `${language}.${key}`,
      );
    }
  }
});

test("language selection supports locale variants, fallback and cycling", () => {
  assert.equal(normalizeLanguage("vi-VN"), "vi");
  assert.equal(normalizeLanguage("unknown"), DEFAULT_LANGUAGE);
  assert.equal(normalizeLanguage(null), DEFAULT_LANGUAGE);
  LANGUAGES.forEach((language, index) => {
    assert.equal(nextLanguage(language), LANGUAGES[(index + 1) % LANGUAGES.length]);
  });
});

test("interpolated strings and durations use the selected language", () => {
  assert.equal(t("vi", "quotaCount", { count: 2, quota: 5 }), "2 / 5");
  assert.equal(t("en", "underHours", { hours: 7 }), "Days under 7h");
  assert.equal(formatDuration(-5400, "vi"), "-1g 30p");
  assert.equal(formatFreshness(null, 120_000, "vi"), "Chưa cập nhật");
  assert.equal(
    formatFreshness(1, 120_001, "en"),
    new Intl.RelativeTimeFormat("en", { style: "short", numeric: "always" }).format(-2, "minute"),
  );
});

test("known cached errors are translated without hiding unknown diagnostics", () => {
  assert.equal(
    translateError("vi", "Not signed in to Zoho People."),
    "Chưa đăng nhập Zoho People.",
  );
  assert.equal(translateError("vi", "Zoho returned HTTP 403"), "Zoho trả về lỗi HTTP 403");
  assert.equal(translateError("vi", "An unexpected diagnostic"), "An unexpected diagnostic");
});
