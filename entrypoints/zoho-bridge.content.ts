import { parseReportIdentifiers } from "../utils/leave";
import type { BridgeFetchRequest, BridgeFetchResponse } from "../types/bridge";

const ZOHO_ORIGIN = "https://people.zoho.com";
const PATHS = {
  attendance: "AttendanceViewAction.zp",
  report: "AttendanceReportAction.zp",
  leave: "leave_view_actions.zp",
} as const;

function isValidBridgeRequest(msg: unknown): msg is BridgeFetchRequest {
  if (!msg || typeof msg !== "object") return false;
  const req = msg as Record<string, unknown>;

  if (req.type !== "ZOHO_BRIDGE_FETCH") return false;
  if (typeof req.csrfToken !== "string" || !req.csrfToken.trim()) return false;
  if (req.kind !== "attendance" && req.kind !== "report" && req.kind !== "leave") {
    return false;
  }
  if (
    req.kind === "attendance" &&
    (typeof req.monthsAgo !== "number" ||
      !Number.isInteger(req.monthsAgo) ||
      req.monthsAgo < 0 ||
      req.monthsAgo > 24)
  )
    return false;
  if (
    req.kind === "leave" &&
    (typeof req.employee !== "string" ||
      !/^\d{1,30}$/.test(req.employee) ||
      typeof req.location !== "string" ||
      !/^\d{1,30}$/.test(req.location))
  )
    return false;
  if (typeof req.url !== "string") return false;

  try {
    const parsed = new URL(req.url);
    if (parsed.origin !== ZOHO_ORIGIN) return false;
    if (!new RegExp(`^/[^/]+/${PATHS[req.kind].replace(".", "\\.")}$`).test(parsed.pathname))
      return false;
    if (parsed.search || parsed.hash) return false;
  } catch {
    return false;
  }

  return true;
}

export default defineContentScript({
  matches: ["https://people.zoho.com/*"],
  runAt: "document_start",
  world: "ISOLATED",
  main() {
    browser.runtime.onMessage.addListener(
      (message: unknown, sender, sendResponse: (res: BridgeFetchResponse) => void) => {
        // Reject messages not originating from this extension
        if (sender.id !== browser.runtime.id) {
          return false;
        }

        if (!isValidBridgeRequest(message)) {
          // Only respond if it was clearly meant for the bridge
          if (
            message &&
            typeof message === "object" &&
            (message as { type?: unknown }).type === "ZOHO_BRIDGE_FETCH"
          ) {
            sendResponse({
              ok: false,
              code: "INVALID_REQUEST",
              message: "Rejected invalid Zoho bridge request parameters.",
            });
            return true;
          }
          return false;
        }

        const body = new URLSearchParams(
          message.kind === "attendance"
            ? {
                mode: "getAttList",
                conreqcsr: message.csrfToken,
                loadToday: "false",
                view: "month",
                preMonth: String(message.monthsAgo),
              }
            : message.kind === "report"
              ? {
                  mode: "getMonthReportForUser",
                  conreqcsr: message.csrfToken,
                  view: "week",
                  preMonth: "0",
                }
              : {
                  key: "newlist_view",
                  leaveyear: "0",
                  employee: message.employee,
                  dataType: "0",
                  location: message.location,
                  conreqcsr: message.csrfToken,
                },
        );

        fetch(message.url, {
          method: "POST",
          credentials: "include",
          headers: {
            Accept: "*/*",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: body.toString(),
        })
          .then(async (res) => {
            if (!res.ok) {
              sendResponse({
                ok: false,
                code: "HTTP_ERROR",
                message: `Zoho returned HTTP ${res.status}`,
              });
              return;
            }

            const rawText = await res.text();
            if (rawText.includes("INVALID_CSRF_TOKEN")) {
              sendResponse({
                ok: false,
                code: "INVALID_CSRF_TOKEN",
                message: "Invalid CSRF token. Please reload your signed-in Zoho People tab.",
              });
              return;
            }

            let data: unknown;
            try {
              data =
                message.kind === "report" ? parseReportIdentifiers(rawText) : JSON.parse(rawText);
            } catch (error) {
              sendResponse({
                ok: false,
                code:
                  message.kind === "report" &&
                  error instanceof Error &&
                  !(error instanceof SyntaxError)
                    ? "INVALID_RESPONSE"
                    : "INVALID_SESSION",
                message:
                  message.kind === "report" &&
                  error instanceof Error &&
                  !(error instanceof SyntaxError)
                    ? error.message
                    : "Session expired or invalid response from Zoho People.",
              });
              return;
            }
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({
              ok: false,
              code: "NETWORK_ERROR",
              message: err instanceof Error ? err.message : "Network error reaching Zoho People.",
            });
          });

        return true; // Keep message channel open for async fetch
      },
    );
  },
});
