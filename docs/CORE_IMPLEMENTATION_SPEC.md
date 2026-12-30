# Zoho Attendance Tracker - Core Implementation Specification

This document describes the behavior that an AI coding agent should reproduce. It is intentionally independent of the current TypeScript/Preact implementation. Preserve the rules below when recreating the extension in Chrome MV3, Firefox, or another browser or programming language.

The result is a private, read-only attendance viewer. It must not submit attendance changes, store credentials, use an external backend, transmit data to a third party, or perform analytics.

## 1. Product goal

The extension shows the user's own Zoho People attendance:

- Today's check-in and expected part-time/full-time checkout targets
- A live countdown and progress bar for the current workday
- A payroll-cycle summary of 6-8 hour days, attendance requests, short-day violations, leave, absences, and hour balance
- Daily and weekly charts, a calendar, quota forecasts, and a previous-cycle comparison
- Read-only leave balances and upcoming leave requests
- An optional notification for each checkout target
- Opt-in check-in and advance checkout reminders, with configurable quiet hours
- A toolbar badge showing the time remaining until the full-day target
- English and Vietnamese language options
- Configurable policy, appearance, portal ID, and refresh behavior

The application should start instantly with cached data, then refresh without blocking the UI. If Zoho cannot be reached or the browser is not signed in, cached data must remain visible and the reason must be shown.

### Translations

UI messages live in `utils/locales/`, with English defining the translation keys.
To add a language, provide the same keys and placeholders in a locale file and
register its code, native name, and short label in `utils/i18n.ts`. The settings
selector and popup language switch use that registry. Use `t` for UI messages and
locale-aware `Intl` formatting for dates and relative times; do not branch on
language codes in components. Run `pnpm test` with Node.js 22.6 or newer to
check translation keys, placeholders, and language selection.

## 2. Browser integration

The extension has three runtime surfaces:

1. **Background worker/service worker**
   - Owns periodic refresh, notifications, badge updates, Zoho tab coordination, archive fetches, and storage changes.
   - Survives idle periods through browser alarms rather than relying on an open popup.
2. **Content bridge**
   - Runs only on the Zoho People domain.
   - Accepts fetch requests from the background worker.
   - Makes same-site POST requests and returns success or a user-readable failure.
   - Must never expose stored credentials or CSRF data to page JavaScript.
3. **Popup and options pages**
   - Popup renders and interacts with cached data.
   - Options page edits policy, themes, portal ID, language, and reminders.

Keep the popup, options page, badge, notifications, and background worker on the same policy and date logic. Do not copy independent implementations of the core calculations.

### Manifest and permissions

Request only:

- Local extension storage
- Periodic alarms
- Browser cookies for Zoho People
- Browser notifications
- Tab discovery and temporary-tab lifecycle access, limited by the Zoho host permission
- Toolbar badge/action access
- Host access to `https://people.zoho.com/*`
- A content script matched to `https://people.zoho.com/*`
- Popup and options-page entry points

MV3 CSP should allow only local extension resources. Do not add remote scripts or network dependencies.

For a Chrome-style manifest:

- Manifest V3
- Module service worker
- One content script injected at `document_start`
- One browser-action/popup
- One options page opened in a tab

## 3. Zoho access model

Do not handle or store the user's password. The data source is the user's existing browser session on Zoho People.

The Zoho portal ID is org-specific. Keep a default ID but allow an explicit override. A normal default URL shape is:

`https://people.zoho.com/{portalId}/AttendanceViewAction.zp`

For this repository or a private org-specific build, the default may be a
build-time/configurable constant. It is not a secret and should not be stored
as a credential. A generic public rebuild should not invent or ship a fake
tenant ID: either require first-run configuration or use an empty setup value
that prompts the user for the portal ID. Do not silently substitute the wrong
organization.

Regional Zoho domains are intentionally outside the current security scope.
The approved host is `people.zoho.com` only. Do not add `.zoho.eu`, `.zoho.in`,
`.zoho.com.au`, or other regional domains unless the product is deliberately
expanded and its permissions, cookie partition keys, content scripts, and
tenant URLs are all changed and documented together.

### CSRF token

Read the `CSRF_TOKEN` cookie from Zoho People, including partitioned cookie contexts if the browser API exposes them. Partitioned cookies take precedence over an unpartitioned cookie with the same name.

- Keep the token in memory only for the current request; store only a signed-in status flag.
- Remove the legacy stored token on background startup.
- Never place the token in a page URL or browser log.
- Re-read the cookie before every refresh.
- A missing token means “not signed in.”

### Bridge fetch

The bridge should accept a request containing:

- Full Zoho attendance endpoint URL
- CSRF token
- Months offset

Validate before fetching:

- The request comes from the extension itself
- Months offset is an integer from 0 through 24
- The URL origin matches the Zoho page origin
- The path has the portal shape `/[^/]+/AttendanceViewAction.zp`

For the leave view, also allow only `/[^/]+/AttendanceReportAction.zp` and
`/[^/]+/leave_view_actions.zp` with fixed, read-only actions. The report request
uses `mode=getMonthReportForUser`, `view=week`, and `preMonth=0`. Extract only
the employee and location identifiers, preserving their exact decimal digits,
then send `key=newlist_view`, `leaveyear=0`, `dataType=0`, and those identifiers
to the leave endpoint. Both requests use the same portal and current CSRF token.
Never hard-code identifiers or retain the report's personal fields.

POST with:

- Existing browser credentials/cookies included
- `Accept: */*`
- Form content type
- `X-Requested-With: XMLHttpRequest`
- Form fields:
  - `mode=getAttList`
  - `conreqcsr={csrfToken}`
  - `loadToday=false`
  - `view=month`
  - `preMonth={monthsAgo}`

Interpret failures:

- HTTP failure: report the HTTP status
- Non-JSON response: report expired or invalid session
- `INVALID_CSRF_TOKEN`: tell the user to reload the signed-in Zoho tab
- Invalid or unexpected response: reject it, preserving the last successful cache

The bridge must reject a URL outside the Zoho origin/path even if it was requested by an extension-internal message.

## 4. Tab and refresh behavior

When no portal ID is configured, detect the `hrportal...` path segment from open
Zoho People tabs and save it locally if there is exactly one distinct ID.
If none is found, prompt the user to open their portal or enter the ID manually;
if multiple IDs are found, ask them to enter the desired ID in settings. Never
replace a configured ID automatically. Manual entry remains available.

Find a Zoho People tab before opening a temporary tab.

- Prefer a tab for the configured portal, then a Zoho tab without a recognizable portal ID; prefer active tabs within each group. Do not use a tab belonging to a different recognizable portal.
- Query tabs only for `https://people.zoho.com/*`.
- If no tab exists, create an inactive tab for the portal overview page, wait up to 20-25 seconds for it to load, perform the fetch, and close it. A configured portal ID and signed-in session are still required.
- Never leave a temporary tab open after success or failure.
- Serialize concurrent Zoho operations so one operation does not close a tab another operation is using.
- An in-memory promise queue is not durable across MV3 service-worker termination. Persist the ID of every temporary Zoho tab in `chrome.storage.session` (or another browser-local equivalent) before navigation and remove it after successful cleanup.
- On every worker startup and refresh alarm, serialize cleanup with Zoho operations, inspect persisted temporary-tab IDs, and close orphaned tabs. If the browser and storage keep running, this also cleans up tabs orphaned by an MV3 crash or worker termination.
- Continue servicing tab-load, storage, or alarm events while waiting for a temporary tab. Do not rely on an idle browser timer reset or assume a worker promise keeps it alive; use the tab load timeout and make cleanup durable.
- If the content bridge has not loaded in an existing tab, ask the user to reload that Zoho tab.

Normal refresh fetches both:

- `preMonth=1`, the previous month
- `preMonth=0`, the current month

The previous month is needed because a payroll cycle can span two calendar months.

The worker should support an archive fetch for a specific months offset from 1 through 24. Archive fetches are for explicit calendar navigation and must not replace the normal rolling cache.

### Scheduling

Create a periodic alarm once, without recreating it repeatedly. The normal period is 15 minutes.

Refresh on:

- Extension install
- Browser startup
- Periodic alarm
- Manual popup refresh
- CSRF cookie changes
- Popup stale-while-revalidate, if the cache is older than five minutes

Keep a stale cache when refresh fails. Store a separate timestamp and error with the time of failure. A later successful refresh clears the error.

The leave tab refreshes independently when opened and its cache is missing or
older than five minutes, and offers a manual retry. Cache only the leave type,
available/used balance, unit, upcoming request dates, and request status; do not
cache reasons, names, employee IDs, or the full Zoho response. Bind the cache to
the portal that supplied it. The API response defines the available date range,
so an empty list means no upcoming leave in the returned data, not necessarily
no future leave at all.

## 5. Storage contract

Store attendance, leave, errors, and reminder gate state in browser extension
session storage. These are cleared when the browser restarts or the extension is
disabled, reloaded, or updated. Store settings in local extension storage and
merge partial policy changes with defaults. Remove legacy local record caches
when the background worker starts.

Session storage keys:

| Key                   | Purpose                                                                          |
| --------------------- | -------------------------------------------------------------------------------- |
| `attendanceData`      | Normalized current/previous-month payload                                        |
| `leaveData`           | Minimized leave balances and upcoming requests                                   |
| `leavePortalId`       | Portal associated with the leave cache                                           |
| `leaveLastSuccessAt`  | Time of the last successful leave refresh                                        |
| `leaveLastError`      | Latest leave refresh error and associated portal                                 |
| `archivedMonths`      | Calendar-only month payloads keyed by `YYYY-MM`                                  |
| `lastSuccessAt`       | Epoch milliseconds of the last successful refresh                                |
| `lastError`           | `{ at, message }` for the latest refresh failure                                 |
| `gateState`           | `{ date, fired }`; prevents duplicate gate notifications                         |
| `temporaryZohoTabIds` | Optional session-scoped list of extension-opened Zoho tab IDs for crash recovery |

Local storage keys:

| Key            | Purpose                                                    |
| -------------- | ---------------------------------------------------------- |
| `zohoSignedIn` | Whether the Zoho CSRF cookie was present at the last check |
| `policy`       | Partial policy overrides                                   |
| `reminders`    | Optional reminder schedules and quiet hours                |
| `portalId`     | Optional org-specific portal ID                            |
| `lang`         | `en` or `vi`                                               |
| `theme`        | `light` or `dark`, optional override                       |
| `scheme`       | Built-in scheme ID or `custom`                             |
| `customScheme` | Custom light/dark colors                                   |
| `activeTab`    | `attendance`, `calendar`, or `leave`                       |

Deleting a setting should restore its default. The stored policy must be validated as a partial override, not blindly trusted.

## 6. Policy defaults

Use these defaults:

| Policy                   | Default                                        |
| ------------------------ | ---------------------------------------------- |
| Payroll cycle start day  | 21                                             |
| Full workday             | 8 hours                                        |
| Short workday            | 6 hours                                        |
| Early part-time offset   | 7 hours 15 minutes                             |
| Early full-time offset   | 9 hours 15 minutes                             |
| Late part-time offset    | 6 hours                                        |
| Late full-time offset    | 8 hours                                        |
| Late-start threshold     | 13:15                                          |
| Late-evening threshold   | 19:30                                          |
| Target mode              | `offset`                                       |
| 6-8 hour-day quota       | 5                                              |
| Attendance-request quota | 3                                              |
| Violations quota         | 3                                              |
| Stale-data threshold     | 30 minutes                                     |
| Holiday status words     | `holiday`, `ngày lễ`, `nghỉ lễ`                |
| Weekend status words     | `weekend`, `week off`, `weekly off`, `off day` |

Additional policy validation rules:

- Short-day duration must be less than full-day duration
- Cycle start day must be between 1 and 28
- Target mode must be `offset` or `worked`
- Numerically supplied values must be finite
- Holiday/weekend keyword lists must be comma-separated in the UI and normalized to non-empty strings

The options UI may reset all settings to these defaults.

## 7. Data shape

The Zoho payload is not part of an official API contract and can change. Treat unknown fields as tolerant extras and preserve raw values for diagnostics.

The observed response fields for attendance, the attendance report, leave
balances, leave requests, and holidays are described in
[`types/zoho-api.ts`](../types/zoho-api.ts). These types document observed
shapes, not guaranteed fields or runtime validation: keep incoming JSON
`unknown` until it has been checked. Zoho may return additional fields or omit
fields in other portals. Numeric IDs can exceed JavaScript's safe integer range;
preserve their original digits instead of relying on `JSON.parse` numbers.

The extension's internal attendance and minimized leave models live in
[`types/attendance.ts`](../types/attendance.ts) and
[`types/leave.ts`](../types/leave.ts); bridge messages live in
[`types/bridge.ts`](../types/bridge.ts). The raw leave response can contain
personal information, but the leave cache must remain limited to the fields
described in the refresh section above.

Expected top-level fields:

- `dayList`: keyed day records
- `entries`: keyed arrays of punch entries

Each day record should accept at least:

- `orgdate`: the day's date
- `tsecs`: recorded seconds for the day
- `status`: portal status text
- `leaveDaysTaken`: leave count, if supplied
- `approvalInfo`: attendance-request information, if supplied

Each entry should accept at least:

- `fdate`: start/punch timestamp
- `tdate`: end/punch timestamp, or `-` for an open session

Two timestamp formats have been observed:

- ISO-like: `YYYY-MM-DD`, optionally with `HH:mm[:ss]`
- Zoho display: `DD-MMM-YYYY - HH:mm`, optionally with seconds or AM/PM

Parsing rules:

- Parse timestamps in local browser time, not by assuming UTC
- Normalize known entry timestamps once during ingestion
- Keep unknown values unchanged
- Never infer or guess unknown date formats
- Log an unrecognized value at most once per refresh
- Treat blank strings and `-` as placeholders

## 8. Payload validation and merging

Before caching a normal or archive payload:

1. It must be a non-null object
2. It must contain a non-array `dayList` object
3. `dayList` must not be empty
4. Every day must have a valid supported `orgdate`
5. At least one day must have a finite numeric `tsecs`

If a normal refresh fails this check, keep the last-good `attendanceData` and set `lastError`.

Merge the previous and current month:

- Key days by `orgdate`
- If both payloads contain the same date, current month wins
- Sort days by date
- Merge entry maps with the same date-key rule
- Normalize entry timestamps

Archive payload handling:

- A cache entry is keyed by the `YYYY-MM` month requested
- Only `dayList` needs to be stored for an archive month
- Before caching, verify that at least one returned day belongs to the requested month
- If Zoho does not return the requested month, fail rather than placing days under the wrong month key
- Fetchable archive months include 1-24 months ago

Never archive a payload as the requested month merely because Zoho returned data.

## 9. Target calculations

### Active workday

Find the earliest valid check-in timestamp for today first. A split shift or
multiple entries on a single day do not create a second workday: the offset
target model remains anchored to the first punch.

If today's check-in is missing, find yesterday's check-in only while yesterday's full-time target is still in the future. This keeps a past-midnight session visible for a short time after midnight.

The active workday object should record:

- `checkin`
- `isFromYesterday`

During an alarm for an elapsed gate, allow an already-elapsed active check-in so that the gate can fire even when the strict “still running” check no longer passes.

### Early versus late start

Compare the check-in clock time with `lateStartAfterMinutes`.

- Check-in at or after 13:15 uses the late offsets: 6 hours part-time and 8 hours full-time
- Earlier check-in uses the early offsets: 7 hours 15 minutes part-time and 9 hours 15 minutes full-time

Offset targets are:

- `partTime = check-in + part-time offset`
- `fullTime = check-in + full-time offset`

The targets must remain anchored to the workday's check-in, even if it is yesterday.

### Worked-hours mode

If target mode is `worked`, calculate remaining hours from the day's raw entries.

For pair-shaped entries containing `tdate`:

- Sum complete `tdate - fdate` intervals
- An open entry with placeholder `tdate` is open from `fdate` only for the
  active workday (today, or yesterday while yesterday's full-time target is
  still in the future)
- A forgotten open entry from an older date must not contribute elapsed time
- Clamp each open interval to `max(0, now - fdate)` so local clock skew or a
  server timestamp slightly ahead of the browser does not produce negative
  worked time
- Ignore entries with invalid start times

For punch-array entries without `tdate`:

- Interpret entries pairwise as alternating start/end punches
- A lone final punch is open since that punch only on the active workday
- Apply the same clock-skew clamp to the lone open punch

For an open workday, projected targets are:

- `partTime = now + 6h - workedTime`
- `fullTime = now + 8h - workedTime`
- Preserve `workedTime >= 0` and never let a complete interval or open
  interval create a negative duration

Worked mode applies only while a session is open. For a completely checked-out day, fall back to offset mode. This prevents the worked projection from drifting forward one second at a time.

The popup may show a worked-hours diagnostic:

- “Worked N hours M minutes”
- “Full day at HH:mm” when open
- “Checked out” when closed
- Mark it divergent if the worked projection differs from the offset target by more than ten minutes
- Divergence is informational unless the user selected worked mode

### Late threshold

A target is late if it is at or after a threshold measured from the workday's check-in date:

`check-in date at policy.lateThresholdMinutes`

Do not determine lateness by the target's own clock time alone. For example, 00:30 after a morning or afternoon start must be considered late.

## 10. Payroll cycle

The cycle is `[cycleStartDay at 00:00, cycleStartDay of next month - 1 second]` when today's date is at or beyond the cycle start day.

Before the cycle start day, the cycle starts on that day of the previous month and ends on the day before that day in the current month.

Quota calculations use only days in the current cycle.

For each recorded day:

- `tsecs > 0` is a worked/recorded day
- `tsecs >= fullDaySeconds`: full day
- `tsecs >= shortDaySeconds` and `< fullDaySeconds`: 6-8 hour day
- `tsecs > 0` and `< shortDaySeconds`: under 6 hours
- `tsecs = 0`: no recorded hours

Attendance request:

- `approvalInfo` is a request if it is:
  - A non-empty array
  - A non-empty object
  - A non-empty string
- Never interpret an empty object or array as a request
- Preserve raw `approvalInfo` only for a tooltip/diagnostic; do not guess its schema

Leave:

- Sum numeric `leaveDaysTaken`

Absence:

- Count a day whose status text is exactly `Absent`

Cycle hour balance:

- Add all `tsecs` across recorded days
- Subtract `fullDaySeconds` for each recorded day
- Show a signed duration
- Show no balance for zero recorded days
- Negative balance should be visually emphasized

## 11. Popup behavior

The popup should use the cached state immediately. Initial paint order:

1. Load policy and appearance settings
2. Read cached attendance, archive, freshness, and error values
3. Render cached data
4. Stale-while-revalidate once if cache is older than five minutes

The popup should not wait for network data before painting.

### Appearance

On first open:

- Use the system light/dark preference
- An explicit saved theme overrides the system preference
- A saved color scheme remains separate from the light/dark mode

Theme and language changes update immediately and are persisted.

### Today view

Show:

- Check-in time
- Part-time target
- Full-time target
- Live countdown for each target
- Worked-hours diagnostic
- Progress from check-in to full-time target
- Part-time marker on the progress rail

Countdown states:

- Future: `HH:MM:SS left`
- Exactly elapsed or elapsed: `Completed`
- Elapsed additionally: `Completed (+Hh Mm)` when at least one hour or minute is recorded
- Late state: visually emphasize a target past the lateness threshold

Use `Yesterday · HH:mm` if the active check-in came from yesterday.

If no active workday exists, show “No record today” or “No data found” and clear stale targets.

The live countdown loop may be updated every second. It must not reparse unknown timestamps or log parse warnings every second.

### Cycle summary

Render quota slots:

- 6-8 hour days
- Attendance requests
- Under-6-hour violations
- Leave days
- Absence count
- Signed cycle balance

Quota styling:

- Exactly at quota: warning/amber
- Over quota: alert/red
- For 6-8 hour days and attendance requests, the same exact/over quota rule
  applies
- Under-6-hour violations are separate: they are red whenever count is
  non-zero, not amber at the allowed violation quota of 3
- The violation quota still controls the number of normal slots and identifies
  overflow slots; it is not an amber grace threshold
- Filled slots beyond the quota: overflow slots

Tooltips should identify the source date and, when available, its hours or raw request detail.

The daily-hours chart should:

- One bar per day in the current cycle
- Reference lines at 6 and 8 hours
- Show sub-6, 6-8, full, or empty classes
- Affected by the configured policy

### Calendar

The calendar has two tabs:

- Attendance
- Calendar

Remember the active tab.

Render a Monday-first grid covering the whole selected payroll cycle.

Day priority:

1. Leave
2. Attendance request
3. Absent
4. Full (>= 8h)
5. Short (>= 6h)
6. Low (>0h and <6h)
7. Holiday/weekend classification
8. Future or no record

For a day with no payload:

- Future day: dashed/future style
- Past day: off/no-record style

Holiday and weekend statuses are keyword-based and case-insensitive:

- Test holiday before weekend
- Match keywords as substrings
- An unmatched status must not be guessed

An attendance request outranks the hours bucket in the rendered cell style, but the tooltip should retain both the hours and raw request detail.

Calendar navigation:

- Up to 12 cycles back
- The bridge may fetch at offsets through 24 so the two-month halves of a
  cycle and clock/calendar boundaries remain reachable
- A 12-cycle limit can require `preMonth=13` for the start half of the oldest
  cycle, because 12 cycles back can cross into the 13th calendar month
- Validate the returned month again and cache only under the requested month key
- Never advance beyond the current cycle
- Fetch only missing months needed by a selected cycle
- Cache each month for the current browser session in `archivedMonths`
- Remember that a fetch was attempted and failed; do not retry it repeatedly during the same popup open
- Manual refresh may retry failed archive months

## 12. Notifications

Schedule one alarm for each checkout target:

- Part-time
- Full-time

Alarms should be re-armed after every refresh and whenever policy changes.

Rules:

- Clear and recreate named alarms after scheduling
- Do not schedule a gate already in `gateState.fired`
- Do not schedule a gate whose target is already elapsed
- A browser alarm missed during sleep may fire late

For each gate notification:

- Name the target time
- Name the gate
- If at least two minutes late, say how long ago the target passed
- Use a localizable notification title/message
- Require interaction
- Provide a 15-minute snooze button

Snoozing clears and recreates the named alarm 15 minutes later.

Long-day notification:

- Trigger once per day if the effective full-time target is in the future and reaches/passes the 19:30 threshold
- Trigger after check-in when there is time to act, rather than waiting for 19:30
- Store `longDay` in `gateState.fired`

Gate state resets or replaces the fired list when the local date changes.

Missing-check-in and advance checkout reminders are disabled by default. When
enabled, their time, days, and lead time are configurable. Check-in reminders
require fresh attendance data and skip known leave, weekends, and holidays.
Advance reminders require an open workday and a non-stale cache. Quiet hours
default to 22:00–07:00 and suppress both new and existing notifications;
suppressed alerts are not delivered later. Equal start/end times disable the
quiet window. All times use the browser's local time zone.

## 13. Toolbar badge

The badge should remain accurate from cached attendance even if the popup is closed.

Without an active check-in:

- Clear the badge text
- Set hover title to “no check-in yet”

With an active check-in:

- Calculate the effective full-time target
- If elapsed: show `OK`
- Otherwise, show remaining whole hours if 60 or more minutes remain, and
  remaining whole minutes below 60 minutes
- If `remainingMs >= 60 * 60 * 1000`, use
  `Math.floor(remainingMs / (60 * 60 * 1000))` for whole hours
- Otherwise use `Math.ceil(remainingMs / (60 * 1000))` for whole minutes, so
  a 30-second remainder shows `1m` and the badge flips to `OK` only when
  elapsed
- Red badge background if the target is at/past the late threshold
- Normal badge background otherwise
- Hover title should include the actual full-time target

Example badge text:

- `3h`
- `45m`
- `OK`

Apply badge colors from the active appearance scheme.

## 14. Freshness and errors

The popup header should show:

- “just now”/minutes/hours/days ago when success is recent
- “never updated” when no success exists
- A stale state at or beyond `staleAfterMinutes`

Do not describe “no record today” as a Zoho error. A freshness timestamp distinguishes missing check-in data from stale connectivity.

If no CSRF token is available:

- Show a login prompt with a link to Zoho People
- Keep rendering cached data

If the latest error is newer than the latest success:

- Show the error in the alert strip
- Preserve the latest cached data

If refresh succeeds:

- Clear `lastError`
- Update cache timestamps and repaint consumers

Unknown worker errors may be shown verbatim. Known network and Zoho errors may be translated.

## 15. Appearance and localization

### Languages

Support at least English and Vietnamese for:

- Popup
- Options page
- Notifications
- Worker-error descriptions
- Calendar and date labels

Unsupported languages fall back to English. Static markup labels must be testable against the translation table.

The language toggle:

- Is a destination label: EN while VI is active and VI while EN is active
- Saves immediately
- Repaints all visible text

### Themes

Provide at least these built-in schemes:

- Gruvbox
- Catppuccin
- Nord
- Dracula
- Solarized
- Tokyo Night
- Everforest
- Rosé Pine
- One Dark
- Kanagawa

Each scheme has light and dark values for:

- Paper
- Panel
- Ink
- Red/stamp
- Green/moss
- Yellow/amber

Derived colors may be generated for:

- Secondary ink
- Muted ink
- Rules
- Strong rules
- Washes
- Red tint/line/text
- Text on red

The custom scheme requires six colors in each mode, matching paper/panel/ink/red/green/yellow. Derive or preserve the remaining tokens.

The options page should preview custom colors immediately, apply the scheme to its own page, and save it only on Save.

## 16. Background message contracts

The background worker should expose small, explicit actions:

| Action              | Input       | Output                                   |
| ------------------- | ----------- | ---------------------------------------- |
| `updateAttendance`  | none        | Success or `{ message }` error           |
| `fetchArchiveMonth` | `monthsAgo` | Success with archive month key, or error |

Each operation should keep the worker alive until its async response is sent.

Storage consumers should subscribe to relevant local-storage changes and repaint rather than polling.

## 17. Security and privacy

- No analytics or telemetry
- No external server
- No password handling
- No third-party credentials
- No cross-origin fetch outside Zoho
- No dynamic remote code
- No secrets in source or build artifacts
- Store attendance and leave only in browser session storage; keep settings in local extension storage
- Uninstalling the extension should remove all stored data
- Links to Zoho People open the domain directly and use browser session cookies

The implementation should treat content-script messages as untrusted. Validate sender identity and action shape before processing.

## 18. Source files in the current implementation

These files are useful references, not requirements for the replacement language:

- [public/manifest.json](public/manifest.json): browser permissions and entry points
- [background.ts](background.ts): refresh, tab handling, alarms, notifications, badge, and messages
- [zoho-bridge.ts](zoho-bridge.ts): in-page Zoho POST bridge
- [policy.ts](policy.ts): policy, dates, target calculations, payload validation, and cycle helpers
- [popup.ts](popup.ts): cache-first popup controller and calendar rendering
- [src/popup-app.tsx](src/popup-app.tsx) and [src/popup-markup.html](src/popup-markup.html): popup mount and markup
- [options.ts](options.ts): settings validation and persistence
- [src/options-app.tsx](src/options-app.tsx) and [src/options-markup.html](src/options-markup.html): options mount and markup
- [i18n.ts](i18n.ts): translations
- [themes.ts](themes.ts): palettes and derived tokens
- [README.md](README.md): additional product behavior and known assumptions
- [PRIVACY.md](PRIVACY.md): privacy intent

## 19. Acceptance checklist

A recreated implementation is complete only if these behaviors pass:

1. Cached data appears immediately on popup open
2. A refresh fetches current and previous months only through a matching Zoho tab/bridge
3. Malformed or empty payloads never replace the last-good cache
4. CSRF removal and refresh failures produce visible, accurate states
5. Payroll cycle boundaries work across month ends and the 21st cycle pattern
6. Early and late check-in targets use the configured offsets
7. Yesterday's session remains visible until its target elapses
8. The earliest check-in anchors offset mode; split shifts do not change it
9. Worked mode clamps open intervals and remains in offset mode for a fully checked-out day
10. 6-8 hour, request, under-6, leave, absence, and balance calculations match the policy
11. 6-8 hour and request colors distinguish under, exactly-at, and over quota; violations are red at any non-zero count
12. Attendance request detection does not count empty objects or arrays
13. Calendar navigation is limited to the current cycle through 12 cycles back
14. The oldest reachable cycle may require an archive fetch at `preMonth=13`
15. Missing archive months fetch once and cache by their real month key
16. Archive fetches never alter normal rolling `attendanceData`
17. Notifications fire once per gate and survive popup closure
18. Snooze recreates a gate 15 minutes later
19. The badge clears, counts down, and shows `OK` in the correct states
20. Policy changes re-arm gates and update badge data without a network refetch
21. Language and theme choices persist and update every relevant surface
22. English and Vietnamese static labels and worker errors remain translated
23. Repeated unknown timestamp values do not produce repeated popup console warnings
24. No attendance data or settings are sent outside the Zoho People origin
25. Orphaned temporary Zoho tabs are removed on worker startup or refresh alarm
