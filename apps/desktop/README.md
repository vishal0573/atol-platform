# @atol/desktop - ATOL desktop app (Electron, Windows)

Electron shell around the same web build as `apps/web`. Tickets: ATOL-528 (shell), ATOL-529
(notifications, tray, badge), ATOL-530 (auto-update). Windows (NSIS, per-user) only; **macOS is an
open question with the client and is not configured.**

## Run

```bash
pnpm --filter @atol/desktop dev          # electron-vite; loads DESKTOP_APP_URL (default http://localhost:5173)
pnpm --filter @atol/web dev              # in another terminal: the Vite dev server + API proxy
pnpm --filter @atol/desktop build        # main + preload -> out/
pnpm --filter @atol/desktop build:web    # builds apps/web and copies dist -> resources/web
pnpm --filter @atol/desktop test         # vitest (security helpers, channel resolution)
pnpm --filter @atol/desktop test:e2e     # Playwright _electron smoke (needs `build` and `build:web` first)
pnpm --filter @atol/desktop icons        # regenerate icons from assets/brand (sharp + icon-gen)
pnpm --filter @atol/desktop dist         # stable installer -> release/stable/
pnpm --filter @atol/desktop dist:staging # staging installer (version gets -staging.N) -> release/staging/
```

Set `ELECTRON_CACHE` / `ELECTRON_BUILDER_CACHE` to a drive with space if the system drive is small.

## How it loads the portal

- **Packaged**: the web build ships as app resources (`resources/web`) and is served from the secure
  custom origin `atol://app/` (SPA fallback, path-traversal safe). Requests to `/api/*` are proxied by
  the main process to the channel API base URL, so the web build keeps its relative `/api/v1` base and
  needs no CORS. Socket.IO connects to the channel socket URL (passed to the preload).
- **Remote/dev**: when `DESKTOP_APP_URL` is set (Vite dev server, or a hosted portal) the window loads
  that origin instead.

## Channels and configuration

`resources/channels.json` holds placeholders per channel (`staging`, `stable`): `apiBaseUrl`,
`socketUrl`, `updateUrl`. Real hosts are supplied at deploy time (edit before packaging, or override at
runtime). The channel is `ATOL_CHANNEL` if set, otherwise derived from the version: `1.2.0-staging.3`
is staging, `1.2.0` is stable.

| Env var                                                   | Purpose                                               |
| --------------------------------------------------------- | ----------------------------------------------------- |
| `DESKTOP_APP_URL`                                         | Load this http(s) portal instead of the bundled build |
| `ATOL_CHANNEL`                                            | `staging` or `stable` override                        |
| `ATOL_API_BASE_URL`, `ATOL_SOCKET_URL`, `ATOL_UPDATE_URL` | Override the channel values                           |
| `ATOL_WEB_ROOT`                                           | Serve the web build from another folder               |
| `ATOL_FORCE_UPDATER`                                      | Run the updater in an unpackaged build (testing)      |

No secrets are bundled. Code signing uses `CSC_LINK` / `CSC_KEY_PASSWORD` from the environment only.

## Security model

`contextIsolation`, `sandbox`, `webSecurity` on; `nodeIntegration` off; no remote module, no webview;
strict CSP (script-src self); `window.open` and new windows denied except http(s) links opened in the
default browser after an allowlist check; navigation limited to the app origin; all permission
requests denied; IPC handlers accept only the main frame of the main window on the app origin and
validate payloads with zod; deep links must be in-app paths. Helpers are unit tested in
`src/main/security.test.ts`.

Preload API (`window.atolDesktop`): `platform`, `appVersion`, `channel`, `socketUrl`, `notify`,
`setBadge`, `setLanguage`, `onNotificationClick`, `update.{getStatus,check,install,onStatus}`.
The web side uses it through `apps/web/src/lib/desktop.ts` (no-op in a browser).

## Notifications, tray, badge

- New notifications from the web app become native Windows toasts, also while minimised. Critical
  ones use a persistent "reminder" toast with sound. Clicking focuses the window and navigates to the
  item's deep link.
- Tray menu: Open, unread count, check for updates / update status, Quit. Labels follow the web app's
  language (EN/HI, default EN). The unread count also drives the taskbar overlay badge and tooltip.

## Auto-update

`electron-updater`, generic provider, one feed folder per channel. The app checks at start and every
6 hours, downloads in the background and installs on next quit. It never restarts by itself: a toast
and the tray menu offer "Restart to install". The per-user NSIS install needs no admin rights.

### Publish layout (placeholders)

```
https://updates.example.invalid/desktop/
  stable/    latest.yml   ATOL-Setup-1.0.1.exe   ATOL-Setup-1.0.1.exe.blockmap
  staging/   latest.yml   ATOL-Setup-1.0.1-staging.2.exe   ...blockmap
```

Upload the contents of `release/stable/` (or `release/staging/`) to the matching folder: the `.exe`,
its `.blockmap` and `latest.yml`. Upload the installer before `latest.yml` so clients never see a feed
pointing at a missing file. Serve over HTTPS with correct content types and no auth.

## Open items

- macOS target pending the client's decision.
- Code signing certificate (ATOL-634); unsigned installers show SmartScreen warnings.
- Brand source PNG is 128 px; request a vector or 1024 px master for crisp large icons.
