interface BridgeRequestBase {
  type: "ZOHO_BRIDGE_FETCH";
  url: string;
  csrfToken: string;
}

export type BridgeFetchRequest = BridgeRequestBase &
  (
    | { kind: "attendance"; monthsAgo: number }
    | { kind: "report" }
    | { kind: "leave"; employee: string; location: string }
  );

export type BridgeFetchResponse =
  | { ok: true; data: unknown }
  | {
      ok: false;
      code:
        | "INVALID_REQUEST"
        | "HTTP_ERROR"
        | "INVALID_SESSION"
        | "INVALID_CSRF_TOKEN"
        | "INVALID_RESPONSE"
        | "NETWORK_ERROR";
      message: string;
    };
