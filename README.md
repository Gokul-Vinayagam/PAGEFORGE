# PageForge

**Your browser, your workspace.** A standalone Chrome/Edge Manifest V3 extension,
implemented in ordered phases. No AI, API keys, accounts, telemetry, remote code,
or application server. The extension contacts only the direct download URLs you add.

**Version 0.2.0 · Phase 2 implemented.** The download engine is available; browser
interception, queues, blocking, editing, media sniffing, and power tools are later
phases. Phase 1 acceptance passed on the user's Chrome and Edge machines. Phase 2
manual acceptance remains open. See [PLAN.md](PLAN.md) and [docs/PHASE-2.md](docs/PHASE-2.md)
for measured results, exact commands, and the acceptance checklist.

## What works today

- Manually add public HTTP(S) files in a React download manager; request access to
  that host at the click. Choose 1–16 segments and optional SHA-256/expected digest.
- HEAD plus a real Range probe; validated 206 responses, 200 single-stream fallback,
  empty/nonempty 416 handling, unknown lengths, and conservative validator checks.
- Parallel fetch, retries with exponential backoff and jitter, pause/resume/cancel,
  global application-read speed limit, and a shared per-host connection cap.
- Stream positional writes into OPFS with bounded buffers. Store durable segment
  maps in IndexedDB. Recover interrupted jobs paused, validate their source on
  Resume, and restart cleanly when saved ranges cannot be trusted.
- Per-segment progress, speed, ETA, retry counts, errors, and computed hashes.
  Save completed files to a chosen folder from the visible manager; optional
  browser-save fallback is capped at 32 MiB. Remove local copies explicitly.
- Phase 1 popup/settings, on-demand Shadow DOM panel, local light/dark/system theme,
  and never-touch domains remain available.
- Strict TypeScript, small typed modules, local fixtures, Vitest, Playwright,
  memory regression tests, a reproducible benchmark, and CI configuration.

There is no download interception, context menu, batch URL input, scheduler, or
job queue in this release. Adding multiple jobs shares the connection/rate limits;
it does not implement the Phase 3 queue. No DRM or media manifest handling is shipped.

## Quick start

Use Node.js 24 LTS (minimum 22.12) and npm. Installation and the initial Playwright
browser download require network access; these are development dependencies.

```sh
npm ci
npm run check
npm run fixtures:range
```

1. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, and
   **Load unpacked** → `dist/`. For a supplied extension ZIP, extract it first and
   select the folder containing `manifest.json`.
2. Open PageForge → Downloads. Paste
   `http://127.0.0.1:4180/file?size=8388608&mode=slow&key=first`.
3. Choose connections, optionally enable SHA-256, click **Add download**, and grant
   the requested host. The local fixture server must still be running.
4. When completed, choose **Save to folder**. Keep the manager open during the copy.
   The output name has a random suffix; the staged copy remains until removed.
5. Use the full [Phase 2 checklist](docs/PHASE-2.md#manual-acceptance-checklist)
   before relying on large transfers. Never-touch exclusions can be edited in Settings.

The source ZIP contains the local Git history through Phase 2. It contains no
installed dependencies; `npm ci` reproduces the pinned dependency set.

### Development and validation

```sh
npm run dev                  # UI preview: /popup.html, /options.html, /downloads.html
npm run check                # lint + formatting + Vitest + strict types + build
npm run fixtures             # Phase 1 page fixture on port 4179
npm run fixtures:range       # Range server on port 4180
npx playwright install chromium
npm run test:engine-browser   # real worker, IDB, OPFS, recovery, 500 MiB + SHA
npm run test:memory           # separate Node RSS regression, generated 500 MiB
npm run test:preview          # React preview smoke tests
npm run test:e2e              # build + actual packaged-extension tests
npm run benchmark            # 32 MiB × 3 trials × 1/4/8 segments × 3 scenarios
npm run package              # artifacts/pageforge-extension.zip
```

The preview disables extension-only actions; it does not simulate successful
operations. Rebuild and reload the unpacked extension after edits. Tests start
their own loopback fixture servers. `PAGEFORGE_CHROMIUM_PATH` can select a compatible
Chromium executable. Actual extension tests require a full extension-capable
Chromium, not `chrome-headless-shell`. CI installs Chromium with dependencies and
runs the same checks; no hosted CI run is claimed before the repository is pushed.

## Architecture and durability

```mermaid
flowchart TD
  UI["Visible React manager"] -->|"Commands + host grant"| SW["MV3 service worker broker"]
  SW -->|"Validated runtime messages"| Host["Offscreen document"]
  Host -->|"Worker RPC"| Engine["Dedicated download worker"]
  Engine -->|"Bounded Range streams"| URL["User-chosen file URL"]
  Engine -->|"Positional writes + flush"| OPFS["OPFS staging files"]
  Engine -->|"Committed segment maps"| DB["IndexedDB"]
  Engine -->|"Snapshots"| Host
  Host -->|"BroadcastChannel"| UI
  UI -->|"Gesture + streamed copy"| Folder["Chosen output folder"]
```

The dedicated worker is necessary because `FileSystemSyncAccessHandle` is only
available there. One handle per job supports positional writes from its segments
without assembling the file in RAM. The offscreen document uses the concrete
`WORKERS` reason to host that worker after the manager closes. It uses only the
`chrome.runtime` extension API; the visible page owns permissions and pickers.

The service worker is a broker, not the transfer process. Progress snapshots use
BroadcastChannel, not runtime heartbeats. No service-worker keepalive loop exists.
Offscreen/worker lifetime is not guaranteed: jobs checkpoint after approximately
1 MiB of writes or one second of progress, and on state transitions. The snapshot
is taken before OPFS flush, then committed in an IndexedDB strict transaction.
Uncommitted bytes may be downloaded again. A flush failure invalidates stored ranges.

On a new engine, interrupted jobs become **paused**, with no automatic network
requests. Resume re-probes the URL and compares strong ETag or Last-Modified,
length, range support, and staged size. Missing/changed validators, missing bytes,
or single-stream fallback cause a clean restart. A Web Lock prevents two workers
from owning the staging files simultaneously. SHA-256 uses bundled `@noble/hashes`
in a second ordered disk pass; it does not load the complete file into memory.

| Path                          | Responsibility                                                                |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `src/background/`             | Sender checks, settings/site policy, host authorization, offscreen creation   |
| `src/downloads/`              | Probe/planner, engine, flow control, checkpoints, streaming hash, export      |
| `src/downloads/storage/`      | Validated IndexedDB records and OPFS adapter                                  |
| `src/downloads/transport/`    | Typed commands and worker RPC                                                 |
| `src/offscreen/`              | Worker host and progress channel                                              |
| `src/ui/`                     | Popup, settings, download forms/progress/actions                              |
| `src/content/`, `src/shared/` | Shadow DOM panel, settings and page policy                                    |
| `tests/downloads/`            | Protocol, recovery, persistence, rate limits, export and trust-boundary tests |
| `tests/browser-engine/`       | Production worker with real browser IDB/OPFS and heap sampling                |
| `tests/e2e/`                  | Packaged extension, offscreen routing, manager lifecycle, restart tests       |
| `tests/fixtures/`, `scripts/` | Generated local files, failure modes, benchmarks, build/package               |
| `docs/results/`               | Raw measured Phase 2 benchmark and memory results                             |

## Permissions and privacy

| Permission                  | Required or optional                | Why and when                                                                             |
| --------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------- |
| `storage`                   | Required; existing                  | Local settings; trusted extension contexts only, no sync                                 |
| `activeTab`                 | Required; existing                  | Temporary page-panel access after toolbar gesture                                        |
| `scripting`                 | Required; existing                  | Inject the packaged isolated content script after policy checks                          |
| `offscreen`                 | **New, required**                   | Host the dedicated OPFS download worker while manager is closed; `WORKERS` reason        |
| `downloads`                 | **New, optional**                   | Requested only by **Browser save**, for a completed staged file ≤32 MiB; no interception |
| `http://*/*`, `https://*/*` | **New, optional host declarations** | Add/Resume requests just the chosen URL's scheme and hostname, to fetch its direct file  |

Chrome host grants cover all paths and ports for that scheme/hostname; they cannot
be restricted to one file or port. No host access is granted on install. These
persistent download grants do not trigger page injection. The broker rechecks
permissions and never-touch policy for Add/Resume. Removing a permission or
changing never-touch settings asks the active engine to pause; this is not a
promise to recall bytes already in flight. Remove grants in the browser's extension
settings. `Enable page tools` controls page injection, not download jobs.

PageForge requests no `cookies`, `webRequest`, `tabs`, `unlimitedStorage`, or native
messaging permission. IndexedDB, OPFS, Web Workers, and the user-gesture directory
picker need no extra manifest permission. The CSP permits HTTP(S) connections for
chosen downloads while keeping scripts/workers local and forbidding `eval`.

Fetch uses `credentials: omit`, no referrer, no cache, and rejects redirects. Login
cookies, form values, passwords, arbitrary auth headers, and original page requests
are neither read nor replayed. Paste a final public file URL. Credential-bearing
`user:password@host` URLs are rejected. URLs (including their query strings), file
metadata, hashes, segment maps, and bytes are stored locally, not encrypted by
PageForge. Avoid pasting secrets in URLs; removing a record removes its staged copy
and metadata, but not an exported file. Browser profile security still matters.

The never-touch list matches exact domains/subdomains and excludes representative
banking/payment domains by default; it is not a complete financial-domain database.
Browser-internal pages, file URLs, and Chrome/Edge store domains are excluded.
No telemetry, analytics, external fonts, CDN code, accounts, remote configuration,
or externally connectable endpoint exists. No content scripts run automatically.

## Measured tests and performance

Phase 2 delivery has **91 passing Vitest tests**, **3 browser engine tests**, and
**3 preview tests**. Lint, formatting, strict types, and production build pass.
The 500 MiB browser test uses actual production worker code and real IDB/OPFS.
The full extension suite is provided but could not launch here because Chromium's
profile socket is denied by the execution sandbox. Phase 1 passed on the user's
machine; this does not imply Phase 2 extension acceptance has passed.

The [delivery notes](docs/PHASE-2.md) separate measured worker heap from Node RSS
and unavailable total-browser RSS. They include 1/4/8 segment benchmark medians and
raw data. These are local fixture measurements, not an Internet speed claim.
The shared-bandwidth scenario shows essentially no benefit from more segments;
eight segments were also slower than four in this run's fast-loopback median.

The packaged tests use a disposable copy with a loopback host grant, avoiding an
automated permission-dialog bypass in the production manifest. Actual Chrome/Edge
permission prompts, directory selection, and forced browser termination remain
manual checks. Test servers are development-only and are not packaged.

## Limitations

- **DRM streams cannot be downloaded.** Widevine/EME, encrypted media, HLS/DASH,
  site extraction, and ffmpeg are outside this phase. No YouTube extractor ships.
- **True IDM-level capability/speed requires the optional native helper**, planned
  only after the other phases work. Even native transfers depend on the server,
  network, and disk. More segments are not guaranteed to help.
- **Servers control correctness.** Ranges require a usable validator. Last-Modified
  can be coarse, and a server that lies about validators cannot be fully detected
  without a trusted expected hash. Unsupported/encoded responses use one stream;
  interrupted single streams restart. Persistent 416 or malformed ranges fail clearly.
- **Public direct files only.** Redirects and authenticated/referrer-bound files
  fail; use the site's normal browser download. Phase 3 may add best-effort session
  integration without bypassing browser restrictions or persisting credentials.
- **Limits are application-level.** The global rate controls consumed bytes;
  browser/TCP buffering can burst. At most 16 network requests run globally,
  with a configurable 1–16 per hostname. Lowering the cap affects new requests;
  existing connections drain. There is no transfer schedule or queued-job policy yet.
- **Storage is finite.** OPFS is quota-managed and may be evicted. Export requires
  space for both staged and final copies. Quota errors retain recoverable progress
  where possible; no unlimited-storage permission is requested. No whole-file RAM
  buffer is created, but browser/OS caches and disk usage are not zero.
- **Saving requires a visible gesture.** Folder selection cannot run offscreen.
  Output names receive a random suffix and existing names are checked; external
  programs writing the same name concurrently cannot be locked out by this API.
  Small-file fallback is capped at 32 MiB and may use browser-managed buffering.
  Keep the manager open during either export. Staging is not automatically removed.
- **Recovery is explicit.** An offscreen document is not immortal; browser closure,
  update, extension reload, or worker loss can interrupt a transfer. Reopen the
  manager and Resume. A browser crash/power loss may lose the last checkpoint.
- **Site modules break when sites change.** Future cosmetic/skip/mute helpers are
  best effort and will not alter DRM streams. DNR is not unlimited/full ABP syntax.
- Future userscripts must use `chrome.userScripts` USER_SCRIPT world with explicit
  trust. World isolation does not prevent imported code from reading DOM or making
  its own network requests; settle that policy before Phase 6. No JS editor ships now.
- Store approval is not guaranteed for the requested breadth. Review single-purpose
  and user-code policies before distribution; propose a narrower core/companion
  split if necessary. No policy or security bypass is implemented.
- Chrome 120+ is the manifest API baseline. Edge, older versions, managed policies,
  and platform-specific dialogs need manual validation. Shadow DOM is style
  isolation, not a security boundary against a hostile page.
- Users are responsible for following site terms and copyright law. Cosmetic tools
  must not bypass authentication, paywalls, or access controls.

## Official implementation references

- [Offscreen document APIs and WORKERS reason](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- [Extension cross-origin network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)
- [Optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- [OPFS synchronous access handles](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemSyncAccessHandle)
- [File System Access and user gestures](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)
- [Browser downloads API](https://developer.chrome.com/docs/extensions/reference/api/downloads)
- [Bundled streaming hash implementation](https://github.com/paulmillr/noble-hashes)
- [Service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome Web Store single-purpose policy](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq)
- [Playwright extension testing](https://playwright.dev/docs/chrome-extensions)

Phase 3 is not started. Complete the Phase 2 manual gate before authorizing it.
