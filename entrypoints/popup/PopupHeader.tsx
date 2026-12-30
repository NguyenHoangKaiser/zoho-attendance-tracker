import { LOCALES, nextLanguage, t, type Language } from "../../utils/i18n";

interface PopupHeaderProps {
  lang: Language;
  theme: "light" | "dark";
  freshness: string;
  refreshing: boolean;
  onLanguage: () => void;
  onTheme: () => void;
  onRefresh: () => void;
  onSettings: () => void;
}

export function PopupHeader({
  lang,
  theme,
  freshness,
  refreshing,
  onLanguage,
  onTheme,
  onRefresh,
  onSettings,
}: PopupHeaderProps) {
  const nextLocale = LOCALES[nextLanguage(lang)];
  return (
    <header class="popup-header">
      <div class="brand">
        <svg class="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="1.5" y="1.5" width="21" height="21" rx="3.5" fill="currentColor" />
          <rect x="5.6" y="5.6" width="5" height="5" rx="1" fill="var(--paper)" />
          <rect x="13.4" y="5.6" width="5" height="5" rx="1" fill="var(--paper)" opacity=".38" />
          <rect x="5.6" y="13.4" width="5" height="5" rx="1" fill="var(--paper)" opacity=".38" />
          <rect x="13.4" y="13.4" width="5" height="5" rx="1" fill="var(--paper)" />
        </svg>
        <a class="brand-link" href="https://people.zoho.com" target="_blank" rel="noreferrer">
          <strong>{t(lang, "attendance")}</strong>
          <span>Zoho People · {freshness}</span>
        </a>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="icon-button lang-button"
          onClick={onLanguage}
          title={nextLocale.name}
          aria-label={nextLocale.name}
        >
          {nextLocale.label}
        </button>
        <button
          type="button"
          class="icon-button"
          onClick={onSettings}
          title={t(lang, "settings")}
          aria-label={t(lang, "settings")}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.36V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.35a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.65 15 1.7 1.7 0 0 0 3.09 14H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.65 1.7 1.7 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.65a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.36 9c.18.6.72 1.02 1.34 1.08H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" />
          </svg>
        </button>
        <button
          type="button"
          class="icon-button"
          onClick={onTheme}
          title={t(lang, theme === "dark" ? "lightMode" : "darkMode")}
          aria-label={t(lang, theme === "dark" ? "lightMode" : "darkMode")}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <button
          type="button"
          class={`icon-button ${refreshing ? "spinning" : ""}`}
          onClick={onRefresh}
          disabled={refreshing}
          title={t(lang, "refresh")}
          aria-label={t(lang, "refresh")}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M20.5 12a8.5 8.5 0 1 1-2.49-6.01" />
            <polyline points="20.5 4 20.5 9.5 15 9.5" />
          </svg>
        </button>
      </div>
    </header>
  );
}
