# PageForge

**Your browser, your workspace.** A standalone Chrome/Edge Manifest V3 extension
being built in ordered phases: downloads, blocking, a visual page editor, media,
and productivity tools. No AI, API keys, accounts, telemetry, or application server.

**Version 0.1.0 · Phase 1 implemented.** This release is a working foundation, not a
working download manager or ad blocker. See [PLAN.md](PLAN.md) for the full roadmap
and [docs/PHASE-1.md](docs/PHASE-1.md) for validation and exact manual checks.

## What works today

- React popup, options, and downloads manager shell, bundled locally with Vite.
- On-demand Shadow DOM page panel with dismiss/Escape and duplicate-injection cleanup.
- Event-driven service worker with validated messages and source checks.
- Device-local settings: enable/pause page tools, system/light/dark theme, editable
  never-touch domains. Changes propagate to open extension pages and dismiss panels.
- Browser/store restrictions and a starter set of banking/payment exclusions.
- Strict TypeScript, ESLint, Vitest unit tests, Playwright extension smoke tests,
  and GitHub Actions CI. Original locally packaged PNG icons.

Downloads, blocking, page editing, userscripts, sniffing, site helpers, and power
tools are **planned**. They are not silently simulated. No IndexedDB, offscreen
page, Web Worker, DNR rules, or download engine is shipped without a real use case;
those arrive with their corresponding phase. The manager page is an honest empty shell.

## Quick start

Use **Node.js 24 LTS** and npm (minimum runtime 22.12). Dependencies are pinned in
`package-lock.json`; installation and the first Playwright browser download require
network access. The installed extension itself makes no network requests in Phase 1.

```sh
npm ci
npm run check
```

Load the resulting `dist/` folder:

1. Chrome: open `chrome://extensions`. Edge: open `edge://extensions`.
2. Enable **Developer mode**, choose **Load unpacked**, and select `dist/`.
3. Pin PageForge, open an ordinary HTTP(S) website, and click the toolbar icon.
4. Choose **Open page panel**, then close the popup. Dismiss the panel or press Escape.
5. Open Settings from the gear, save a preference, and reload to confirm persistence.

If using the supplied extension ZIP, extract it and select the extracted folder
containing `manifest.json`; browsers do not load an unpacked extension from a ZIP.
The source archive includes a local Git repository and the Phase 1 commit.

### Development

```sh
npm run dev           # localhost UI previews; /popup.html, /options.html, /downloads.html
npm run build         # typecheck + production extension in dist/
npm run lint
npm test
npm run test:watch
npm run fixtures      # local manual-test page at http://127.0.0.1:4179
npx playwright install chromium
npm run test:e2e      # rebuild + real extension tests using bundled Chromium
npm run test:preview  # UI-only Playwright smoke tests
npm run package       # artifacts/pageforge-extension.zip
```

`npm run dev` previews React pages only. It displays a preview notice and disables
extension-only actions; it does not emulate successful browser operations. Do not
load the development server as an extension. After code changes, rebuild, reload
PageForge from the extensions page, and refresh test tabs. CI installs Chromium
with `npx playwright install --with-deps chromium` on Linux.

## Architecture

```mermaid
flowchart TD
  UI["React popup / options / manager"] -->|"Validated requests"| SW["MV3 service worker"]
  UI -->|"Read preferences"| Settings["chrome.storage.local"]
  SW -->|"Write preferences"| Settings
  SW -->|"User gesture + page policy"| Content["Isolated content script / Shadow DOM"]
  Content -->|"Authorization request"| SW
  SW -. "Phase 2: durable jobs" .-> DB["IndexedDB / OPFS"]
  SW -. "Phase 2+: task coordination" .-> Offscreen["Offscreen document"]
  Offscreen -. "Heavy processing" .-> Worker["Web Workers / bundled WASM"]
  Offscreen -. "Persist segments" .-> DB
```

Solid edges are implemented. Dashed edges describe later phases. The worker
registers listeners synchronously on every start. Settings are re-read for each
privileged action; no durable state depends on globals, timers, or a permanently
running service worker. The only in-memory promise coordinates initialization.

| Path                   | Responsibility                                                       |
| ---------------------- | -------------------------------------------------------------------- |
| `public/manifest.json` | Minimal MV3 permissions, local-only CSP, extension entry points      |
| `src/background/`      | Storage access control, validation, authorization, script injection  |
| `src/content/`         | Idempotent page panel and listener cleanup, isolated execution world |
| `src/shared/`          | Settings schema, message protocol, domain/restricted-page policy     |
| `src/ui/`              | React popup, options form, manager shell, shared themes              |
| `scripts/`             | Separate classic content-script build and distribution ZIP           |
| `tests/unit/`          | Settings, policy, message trust boundary, manifest contract          |
| `tests/e2e/`           | Packaged-extension lifecycle, real storage, DOM isolation tests      |
| `tests/fixtures/`      | Loopback-only fixture page/server; development use only              |
| `docs/`                | Phase delivery notes and manual test instructions                    |

The content script is built separately as a self-contained IIFE. Chrome injects
classic content scripts, so it must not depend on Vite-generated ESM imports.
React pages and the module service worker can use local ESM chunks normally.

## Permissions and privacy

| Permission in Phase 1 | Why it is present                                                | Scope                                                |
| --------------------- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| `storage`             | Save theme, enabled state, never-touch domains                   | `chrome.storage.local`, not sync; no page data       |
| `activeTab`           | Inspect the invoked tab and temporarily authorize the page panel | User gesture; no persistent host grants              |
| `scripting`           | Inject the packaged content script                               | Isolated world, main frame only, after policy checks |

There are **no host permissions**, optional host declarations, automatic content
scripts, externally connectable endpoints, or web-accessible resources in this
build. The browser may expose the invoked tab's URL through `activeTab`; it is used
only to check page eligibility, displayed as a hostname, and not stored or logged.

`chrome.storage.local` is restricted to trusted extension contexts. Content scripts
receive only yes/no authorization via messages; they cannot request privileged
settings changes. Malformed persisted settings fail closed. The worker checks both
sender identity and the exact allowed extension page URL for privileged messages.

The never-touch list matches exact domains and subdomains, not arbitrary substrings.
It excludes representative payment/banking domains by default. **It is not a complete
financial-domain database**: add your own sites before use. Internal browser pages,
local files, and Chrome/Edge store domains are always excluded. Phase 1 injects
nothing automatically, and it reads no form values, passwords, cookies, or page text.

No analytics, external fonts, CDN libraries, remote configuration, `eval`, or AI SDKs
are shipped. Extension-page CSP blocks external connections in Phase 1. Future
network functionality must be added deliberately: user-chosen download/list URLs,
with per-origin permissions requested only when needed. Later modules will document
each additional API permission in the phase that introduces it. This repository is
not a claim that every listed API can be optional under Chrome's manifest rules.

## Tests and their scope

Delivery results: lint/formatting, strict types, build, all 48 unit tests, and all
3 UI preview browser tests passed. The 4 packaged-extension tests are supplied but
could not execute here: this sandbox denies Chromium's required profile socket.
They are an outstanding acceptance gate, not a claimed pass. See the delivery notes.

`npm run check` runs lint, unit tests, TypeScript, and production builds. Playwright
loads the compiled extension into a persistent Chromium profile and checks real
worker messaging, local storage across a full browser restart, UI errors, absence
of extension-page HTTP requests, Shadow DOM style isolation, dismissal, and exclusions.

Automation cannot grant `activeTab` by clicking browser chrome. Tests copy `dist/`
into a disposable directory and add **only** `http://127.0.0.1/*` to that test copy's
host permissions. The production manifest remains unchanged and is checked by unit
tests. Injection from the real toolbar, actual permission UX, Chrome, and Edge
remain manual acceptance checks. Chromium e2e is not a substitute for them. UI preview tests are separate and do not
validate extension APIs.

No third-party pages or private browser profiles are used by tests. The fixture
server listens only on loopback; it is not a product dependency. GitHub Actions
runs the same checks and uploads the built extension plus failure reports. The
workflow is provided; a hosted CI run requires pushing this repository to GitHub.
If a compatible Chromium is already installed, set `PAGEFORGE_CHROMIUM_PATH` to its
absolute executable path to use it instead of the Playwright browser download.

## Limitations and design decisions

- **DRM streams cannot be downloaded.** Widevine/EME and encrypted streams are out
  of scope. No core YouTube extraction; no advanced extractor is included.
- **True IDM-level capability/speed requires the optional native helper.** Even
  then, speed depends on the network, storage and server. Multiple Range requests
  are not guaranteed to outperform a single connection. Phase 11 is not started.
- **Service workers sleep.** Later transfers must checkpoint to IndexedDB/OPFS and
  validate ETag/Last-Modified before resuming. Neither worker lifetime nor an offscreen
  document guarantees uninterrupted execution or an awake browser for scheduled jobs.
- **Protected requests are best effort.** Browser-managed credentials may work for
  same-session requests where allowed, but forbidden headers, cookie policies, URL
  expiry, CSRF tokens, referrer restrictions, and non-replayable requests prevent a
  universal copy of page authentication. Proposed fallback: the browser's original
  download, without persisting cookies/tokens or bypassing server restrictions.
- **A folder picker requires a gesture in a visible page.** Offscreen documents cannot
  provide an interactive picker; they expose only the runtime extension API. The
  planned approach uses a visible manager page for permission and OPFS for staging.
- **OPFS is subject to quotas and eviction.** Saving and large-file remuxing need
  explicit limits; ffmpeg.wasm may buffer significant data despite OPFS staging.
- **DNR is not full ABP syntax or unlimited blocking.** Rule limits and unsupported
  expressions will be surfaced. Accurate counts must use production-supported APIs,
  not assume unpacked-only DNR debugging events are available to store users.
- **Site modules break when sites change.** Cosmetic filtering/skip/mute helpers are
  best effort and need health checks. They will not alter DRM or guarantee removal
  of video advertisements, popups, consent dialogs, or anti-adblock walls.
- **Userscripts require explicit trust.** The future manager will use only the
  `chrome.userScripts` USER_SCRIPT world, check API availability, and explain the
  browser's user-script toggle. An isolated world is not a sandbox that prevents
  a user-imported script from reading the DOM or making its own network requests.
  Before Phase 6, resolve whether the project's no-network rule also forbids that
  user code. No userscript execution is implemented now.
- **Store approval is not guaranteed.** The requested breadth may need a narrower
  core/companion split under single-purpose policy. Review before implementing or
  distributing a conflicting feature; do not work around policy silently.
- Shadow DOM prevents normal page CSS from leaking into the panel; it is not a
  security boundary. A hostile page can remove or obscure it. This is a diagnostic
  panel, not the full visual editor. No automatic SPA edits exist until Phase 5.
- Chrome 120+ is the manifest API baseline. The bundled Chromium version used for
  validation is recorded in the delivery notes. Edge and oldest-version testing
  are manual; API/permission availability can differ under managed-browser policies.
- Users are responsible for following site terms and copyright law. Cosmetic
  overlay tools must not bypass authentication, paywalls, or access controls.

## Official references

- [activeTab and temporary page access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)
- [scripting and execution worlds](https://developer.chrome.com/docs/extensions/reference/api/scripting)
- [Storage and access levels](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Offscreen document restrictions](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- [userScripts and the Allow User Scripts toggle](https://developer.chrome.com/docs/extensions/reference/api/userScripts)
- [DNR capabilities and quotas](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)
- [Chrome Web Store single-purpose policy](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq)
- [Playwright extension testing](https://playwright.dev/docs/chrome-extensions)

## Next phase

After the outstanding extension acceptance checks, Phase 2 implements the download engine against a local Range-capable server, with
pause/resume and persistence tests before integration with browser downloads.
Phases are completed and committed in order; see the acceptance gates in `PLAN.md`.
