import { t, type Language } from "./i18n.ts";

// Cached errors and bridge responses from existing installations contain messages rather than codes.
const ERROR_KEYS = {
  "Configure your Zoho Portal ID in extension options.": "errorPortal",
  "Multiple Zoho portals are open. Choose a Portal ID in extension options.":
    "errorMultiplePortals",
  "Not signed in to Zoho People.": "errorSignIn",
  "Open a signed-in Zoho People tab to refresh attendance.": "errorOpenTab",
  "Reload the signed-in Zoho People tab before refreshing.": "errorReloadTab",
  "Timed out waiting for temporary Zoho tab to load.": "errorTabTimeout",
  "Temporary Zoho tab closed before it finished loading.": "errorTabClosed",
  "Failed to create temporary Zoho People tab.": "errorCreateTab",
  "Rejected invalid Zoho bridge request parameters.": "errorInvalidRequest",
  "Invalid CSRF token. Please reload your signed-in Zoho People tab.": "errorInvalidCsrf",
  "Session expired or invalid response from Zoho People.": "errorSession",
  "Network error reaching Zoho People.": "errorNetwork",
  "Unknown refresh error": "errorRefresh",
  "Invalid Zoho response: expected an object.": "errorResponseObject",
  "Invalid Zoho response: missing dayList.": "errorMissingDays",
  "Invalid Zoho response: malformed day record.": "errorMalformedDay",
  "Invalid Zoho response: unsupported orgdate.": "errorUnsupportedDate",
  "Invalid Zoho response: no numeric recorded hours.": "errorMissingHours",
  "Invalid Zoho report: missing employee information.": "errorReport",
  "Invalid Zoho report: missing employee or location identifier.": "errorReport",
  "Invalid Zoho leave response.": "errorLeave",
  "Invalid Zoho leave balance.": "errorLeave",
  "Invalid Zoho leave entry.": "errorLeave",
  "Unknown leave refresh error": "errorLeave",
  "Leave refresh did not return a valid response. Reload the extension and the signed-in Zoho tab, then try again.":
    "errorLeaveNoResponse",
} as const;

export function translateError(lang: Language, message: string): string {
  if (Object.hasOwn(ERROR_KEYS, message)) {
    return t(lang, ERROR_KEYS[message as keyof typeof ERROR_KEYS]);
  }
  const http = /^Zoho returned HTTP (\d{3})$/.exec(message);
  return http ? t(lang, "errorHttp", { status: http[1]! }) : message;
}
