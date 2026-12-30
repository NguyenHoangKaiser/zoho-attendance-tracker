const ZOHO_ORIGIN = "https://people.zoho.com";

export function portalIdFromUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.origin !== ZOHO_ORIGIN) return null;
    const segment = url.pathname.split("/")[1];
    return segment && /^hrportal[a-z0-9_-]+$/i.test(segment) ? segment : null;
  } catch {
    return null;
  }
}

export function portalIdsFromUrls(urls: (string | undefined)[]): string[] {
  return [...new Set(urls.map(portalIdFromUrl).filter((id): id is string => id !== null))];
}
