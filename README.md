# Zoho Attendance Tracker

Zoho Attendance Tracker is a private, read-only browser extension for viewing your own
Zoho People attendance and leave data.

The extension uses your existing signed-in Zoho People session. It does not ask for your
password, submit attendance changes, run an external backend, or include analytics.

![Zoho Attendance Tracker screenshot](docs/store-screenshot.png)

## Features

- Live today's check-in status, checkout countdown, and progress
- Payroll-cycle summaries with 6-8 hour days, attendance requests, violations, leave,
  absences, and hour balance
- Daily and weekly charts, cycle calendar, quota forecasts, and previous-cycle comparison
- Read-only leave balances and upcoming leave requests
- Optional checkout notifications and configurable check-in or advance checkout reminders
- Toolbar badge with time remaining until the full-day target
- English and Vietnamese interfaces
- Light and dark themes, including custom color schemes
- Configurable payroll policy, portal ID, language, and refresh behavior
- Cached session data so the popup remains useful while Zoho is unavailable

## Requirements

- Node.js 22.6 or newer
- pnpm
- Chrome or Firefox
- A signed-in Zoho People account on `https://people.zoho.com/*`

## Install for development

```sh
pnpm install
pnpm dev
```

In Chrome:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose `.output/chrome-mv3-dev`.

For Firefox:

```sh
pnpm dev:firefox
```

Then load the development build through `about:debugging` in the Firefox temporary add-on
workflow.

## Build a release package

Chrome:

```sh
pnpm build
pnpm zip
```

Firefox:

```sh
pnpm build:firefox
pnpm zip:firefox
```

The built extension and ZIP package are written under `.output`.

## Configure Zoho access

Open the extension options page and set the Zoho portal ID if it is not detected
automatically. The normal Zoho portal URL shape is:

```text
https://people.zoho.com/{portalId}/AttendanceViewAction.zp
```

Keep a Zoho People tab open and signed in. The extension locates an existing matching tab
or may open a temporary tab to perform a refresh.

Settings include:

- Portal ID
- Language
- Light, dark, or custom appearance
- Payroll cycle start day and quotas
- Part-time and full-time targets
- Holiday and weekend keywords
- Check-in reminders
- Advance checkout reminders
- Quiet hours

## Privacy

The extension sends read-only attendance and leave requests only to
`https://people.zoho.com/*` using the user's existing browser session. It reads the Zoho
CSRF cookie only as needed and never stores the CSRF token or password.

Attendance and summarized leave caches use browser extension session storage and are
cleared when the browser restarts or the extension is disabled, reloaded, updated, or
removed. The portal ID and settings remain in local extension storage.

See the [privacy policy draft](docs/PRIVACY_POLICY_DRAFT.md) for the complete data and
retention description.

## Development

```sh
pnpm format          # Format supported project files
pnpm format:check    # Check formatting
pnpm run compile     # Type-check
pnpm test            # Run tests
pnpm run build       # Build for Chrome
pnpm run build:firefox
```

Tests are written with Node's built-in test runner and do not require a real Zoho account.
When the behavior or Zoho response handling changes, add a focused test under `tests/`.

## Project structure

- `entrypoints/` - background worker, Zoho content bridge, popup, and options UI
- `components/` - small shared UI components
- `utils/` - policy, cache, leave, calendar, insights, reminders, themes, and translations
- `types/` - internal and observed Zoho response types
- `tests/` - Node test suites
- `docs/` - implementation specification, privacy draft, and store release notes

## Documentation

- [Core implementation specification](docs/CORE_IMPLEMENTATION_SPEC.md)
- [Privacy policy draft](docs/PRIVACY_POLICY_DRAFT.md)
- [Chrome Web Store release preparation](docs/CHROME_WEB_STORE.md)
- [Contributing](CONTRIBUTING.md)
