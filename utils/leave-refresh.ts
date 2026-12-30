const INVALID_RESPONSE =
  "Leave refresh did not return a valid response. Reload the extension and the signed-in Zoho tab, then try again.";

export function assertLeaveRefreshResponse(response: unknown): void {
  if (response && typeof response === "object" && !Array.isArray(response)) {
    if ("ok" in response && response.ok === true) return;
    if (
      "ok" in response &&
      response.ok === false &&
      "message" in response &&
      typeof response.message === "string" &&
      response.message.trim()
    ) {
      throw new Error(response.message);
    }
  }
  throw new Error(INVALID_RESPONSE);
}
