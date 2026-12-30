import assert from "node:assert/strict";
import test from "node:test";
import { portalIdFromUrl, portalIdsFromUrls } from "../utils/portal.ts";

test("detects distinct portal IDs only from Zoho People portal paths", () => {
  const portal = "hrportal123";
  assert.equal(portalIdFromUrl(`https://people.zoho.com/${portal}/zp#home`), portal);
  assert.equal(portalIdFromUrl("https://people.zoho.com/zp#hrportal123"), null);
  assert.equal(portalIdFromUrl("https://people.zoho.com/login/hrportal123"), null);
  assert.equal(portalIdFromUrl("https://people.zoho.com.evil.example/hrportal123/"), null);
  assert.equal(portalIdFromUrl("http://people.zoho.com/hrportal123/"), null);
  assert.equal(portalIdFromUrl("not a URL"), null);
  assert.deepEqual(
    portalIdsFromUrls([
      `https://people.zoho.com/${portal}/`,
      `https://people.zoho.com/${portal}/zp`,
      "https://people.zoho.com/hrportal456/",
    ]),
    [portal, "hrportal456"],
  );
});
