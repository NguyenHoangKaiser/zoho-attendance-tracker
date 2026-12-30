# Privacy policy draft

This draft must be reviewed, completed with a public support contact, and
published at a publicly accessible URL before it is submitted to the Chrome Web
Store. Verify that it accurately describes the released version and the
publisher's practices.

## Data the extension uses

Zoho Attendance Tracker displays attendance and leave information from the
user's existing Zoho People session. It reads:

- The Zoho People portal ID and the URLs of matching open Zoho People tabs, to
  locate the portal and communicate with it.
- The Zoho People CSRF cookie and existing browser session, to make requests to
  Zoho on the user's behalf. The extension does not ask for a password.
- Attendance records, working times, status and approval information, and
  other fields returned as part of attendance records.
- Leave balances and leave requests, including leave types, dates, and approval
  statuses. Depending on an organization's leave types, this information can
  be sensitive.
- Settings, reminder preferences, and extension state supplied or generated
  when the extension is used.

## Use, storage, and sharing

The extension uses this information to display attendance and leave, calculate
summaries and reminders, and refresh its cached data. Requests are sent over
HTTPS to `people.zoho.com` using the user's existing Zoho session. Zoho receives
those requests under its own terms and privacy practices.

Attendance records, including additional fields Zoho returns in individual
attendance records, are cached in browser extension session storage. Leave data
is stored there as summarized balances and upcoming requests; the leave
response's reason field is not included in that summary. Error messages,
reminder gate state, and temporary tab IDs are also stored in session storage.
The portal ID, settings, and a sign-in status flag are kept in local extension
storage.

The extension reads the CSRF cookie when needed and does not retain its value in
extension storage. A CSRF value stored by an older version is removed when the
updated background worker starts.

This version does not send data to a developer-operated server and does not
include analytics or advertising. It does not sell user data. Data is exchanged
with Zoho as needed to provide the extension's features. The extension's use and
transfer of user data adheres to the Chrome Web Store User Data Policy, including
its Limited Use requirements.

## Retention and deletion

Session data can remain after signing out of Zoho, but is cleared when the
browser restarts or the extension is disabled, reloaded, updated, or removed.
Local settings remain until removed; uninstalling the extension removes its
local extension storage. Older locally stored attendance and leave caches are
removed when the updated background worker starts. Uninstalling does not sign
the user out of Zoho or delete data held by Zoho. Zoho's own data retention and
deletion practices are separate.

## Contact

Before publication, add a public support email or URL controlled by the
publisher here.
