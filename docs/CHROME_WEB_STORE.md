# Chrome Web Store release preparation

This document is a draft for the publisher. Review the current Chrome Web Store
policies, the actual release build, and the publisher's practices before
submitting; this is not a compliance determination.

## Release blockers and publisher decisions

1. Review and complete [the privacy policy draft](./PRIVACY_POLICY_DRAFT.md),
   add a public contact, and publish it at a publicly accessible URL. Add that
   URL to the dashboard. Google requires a privacy policy even for data handled
   only locally.
2. Verify the handling of remaining persistent data before submitting.
   Attendance and leave caches now use in-memory extension session storage, and
   legacy local caches are removed on startup. The portal ID and settings still
   use `chrome.storage.local` without extension-managed encryption. Google's
   [user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
   states that stored user data must be protected at rest using strong
   encryption. Confirm the applicable requirements for those remaining values
   and any browser or operating-system storage. Do not claim that local
   settings are encrypted by the extension.
3. Check that the name, description, and any affiliation statement are accurate
   and comply with Zoho's trademark rules. The name must not imply authorization
   or endorsement that the publisher does not have.
4. Review the provided [640x400 screenshot](./store-screenshot.png), which
   shows the extension UI with synthetic leave data. Add further screenshots if
   desired. Never publish real attendance, leave, account identifiers, cookies,
   or tokens. See [image requirements](https://developer.chrome.com/docs/webstore/images).
5. Test the final package with a signed-in Zoho People account and a suitable
   test portal. Test portal detection, attendance, leave, reminders, existing-tab
   and temporary-tab refresh, sign-out, and upgrade from an older version.
   Make reviewer test instructions and an authorized test account available if
   needed; do not put credentials into the source or public listing.
6. Confirm the publisher account, verified email and 2-Step Verification
   requirements, distribution countries, and support contact in the
   [developer dashboard](https://chrome.google.com/webstore/devconsole).
   Registration requires a one-time fee.

## Listing draft

**Name:** Zoho Attendance Tracker

**Short description:** Read-only attendance, leave, and reminders for Zoho People.

**Single purpose:** Help users view and understand their own Zoho People
attendance and leave records.

**Description:**

View attendance and leave information from your signed-in Zoho People account.
Explore your calendar, recorded work hours, cycle summaries, leave balances and
upcoming leave. Configure optional reminders and appearance settings.

The extension accesses your Zoho People session and portal URL to request your
records. Attendance and summarized leave are cached in browser memory for the
current session; settings remain in local extension storage. Attendance refreshes
periodically. The extension does not send your data to a developer-operated
server. Your existing Zoho People account and a supported `people.zoho.com`
portal are required.

## Permissions justification draft

- **storage:** Store session-only attendance and leave caches, portal ID,
  display settings, reminder preferences, and temporary-tab cleanup state.
- **alarms:** Schedule periodic refresh and configured reminders.
- **cookies:** Read the Zoho People CSRF cookie needed for requests made with
  the user's existing session.
- **notifications:** Display attendance-related reminders.
- **`https://people.zoho.com/*` host access:** Detect an open Zoho portal, use
  its tab or an inactive temporary tab, and request attendance and leave data
  through the Zoho page. It also permits access to matching tab URLs; the broad
  `tabs` permission is not requested.

For the Privacy tab, review all applicable data categories against Google's
current labels. Relevant data includes authentication information, Zoho portal
and tab URLs, and website content including attendance and leave records; leave
types can also be sensitive. Local processing and storage must be disclosed.
Answer the Limited Use certifications only after verifying the publisher's
actual practices. No remote code is used by this extension.

## Package and submit

1. Run `npm test`, `npm run compile`, `npm run format:check`, and `npm run zip`.
2. Upload the Chrome ZIP in `.output` to the
   [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Complete Store Listing, Privacy, Distribution, and any needed Test
   Instructions. Select deferred publishing if the release should not go live
   immediately after approval.

See Google's [publishing guide](https://developer.chrome.com/docs/webstore/publish)
and [privacy dashboard guide](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).
