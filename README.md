# PageForge

**Your browser, your workspace.** A local Chrome/Edge Manifest V3 extension. No AI,
API keys, accounts, telemetry, remote configuration, remote code, or application
server. Network requests are limited to download URLs the user chooses or explicitly
opts into intercepting. Test servers are development fixtures, not product services.

**Version 0.3.0 · Phase 3 implemented.** Phase 1 and Phase 2 acceptance passed on the
user's Chrome and Edge machines. Phase 3 manual/packaged-extension acceptance remains
open. See [PLAN.md](PLAN.md) and [docs/PHASE-3.md](docs/PHASE-3.md). **Phase 4 has not
started.** No blocker, editor, site extractor, or media-sniffing feature is included.

## What works

- Phase 2 segmented engine: HEAD/Range validation, 1–16 segments, retries, shared
  connection and read-rate limits, pause/resume/cancel, durable checkpoints, OPFS
  streaming, optional streaming SHA-256, folder export and bounded browser export.
- **Opt-in interception, OFF by default:** extension/size/domain filters, never-touch
  checks, existing host grants, final redirected URL, suggested filename, and a
  conservative handoff that preserves the original while a candidate is validated.
- Optional **Download with PageForge** context menu for links, images, video/audio.
  Granted targets enter the queue; otherwise the visible manager requests access.
- Durable IndexedDB queue with 1–8 concurrent jobs, pause/resume all, manual retry,
  and optional transient-failure retries with backoff. Browser restart defaults to
  paused; auto-resume is opt-in and limited to durable authorized URLs.
- Start/stop times through optional `chrome.alarms`. Browser must be running;
  device sleep and browser load may delay execution. A missed stop wins over a
  missed start. Explicit Pause all also clears pending start/stop times.
- Toolbar-invoked **Grab all links**: at most 1,000 resource URLs from the main
  document, extension/regex filtering, selection, and sizes only where already
  available in Resource Timing. No automatic injection or speculative size fetches.
- Batch pasted URLs and one numeric pattern per line, such as `file[001-050].jpg`.
  Preview and select before queueing; hard maximum 200 expanded URLs/stored jobs.
- Filename categories, search, host-grant management, and browser-supported
  Open file/Show in folder for browser-saved outputs.
- Optional browser-managed cookies for an explicitly selected session-only job.
  No cookie extraction, original authentication-header replay, or POST-body capture.
- Phase 1 popup/settings, light/dark/system theme, gesture-injected Shadow DOM panel,
  and never-touch domains remain available.

## Quick start

Use Node.js 24 LTS (minimum 22.12) and npm. Dependencies are pinned. Installing them
and Playwright requires network access; the installed extension uses local bundles.

```sh
npm ci
npm run check
npm run fixtures:range
```

1. Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose
   Load unpacked, and select `dist/`. Extract the supplied extension ZIP first.
2. Open PageForge → Downloads. Add
   `http://127.0.0.1:4180/file?size=8388608&mode=slow&key=first` and grant its host.
3. To resume a public URL after a browser restart, explicitly check **Remember URL
   for restart** and confirm it contains no tokens/secrets. Otherwise the full URL
   stays session-only and must be supplied again after worker/browser termination.
4. Complete a file, then Save to folder. Keep the manager open while exporting.
   Browser save is limited to 32 MiB; folder output supports larger files subject
   to storage quota and free space. Staging remains until you remove it.
5. Open **Download integration & queue settings** to enable the optional features.
   Interception additionally needs a previously granted host; use **Granted download
   hosts**. Enable it only after reading the handoff rule below.
6. Visit `http://127.0.0.1:4180/fixture-page` for redirected/download/link fixtures.
   Open the toolbar popup there and choose Grab all links to review a selection.

The source ZIP includes Git history through Phase 3; it excludes installed
`node_modules`. Rebuild and reload the unpacked extension after code changes.

### Development and checks

```sh
npm run dev                  # UI preview only; extension actions are disabled
npm run check                # lint + formatting + Vitest + strict TS + production build
npx playwright install chromium
npm run test:engine-browser   # actual worker, IDB, OPFS, cookies, queue, 500 MiB
npm run test:memory           # separate generated 500 MiB Node RSS regression
npm run test:preview          # React previews, defaults, 50-URL preview, layout
npm run test:e2e              # rebuild + packaged-extension integration tests
npm run fixtures             # Phase 1 page fixture, port 4179
npm run fixtures:range       # download/link/auth/failure fixtures, port 4180
npm run benchmark            # local 1/4/8 segment benchmark, not an Internet speed claim
npm run package              # artifacts/pageforge-extension.zip
```

`PAGEFORGE_CHROMIUM_PATH` selects an existing compatible executable. Actual extension
E2E requires full extension-capable Chromium, not chrome-headless-shell. CI installs
Chromium and runs the checks; no hosted CI run is claimed before pushing to GitHub.

## Interception handoff rule

**The original browser download is never paused or cancelled merely because a
PageForge job starts.** It keeps running while PageForge obtains a complete candidate.
Only after candidate completion, durable staging, SHA-256 computation, and matching
available type/size checks may PageForge cancel an original that is still active
and eligible. If the browser finishes first, or the candidate fails/changes, the
browser copy is retained and the candidate is discarded. Browser files/history
are never erased as part of this handoff. There may be duplicate network traffic.

The downloads API supplies metadata, not the original response stream or request
body. To avoid guessing the method, an optional observational `webRequest` listener
records recent GET/non-GET evidence for granted hosts in bounded memory. It requests
**no headers and no request bodies**, never blocks requests, and records nothing
while interception is off. Missing/ambiguous method evidence, unknown sizes, denied
host grants, signed/query-bearing URLs, incognito, unsafe downloads, other extension
downloads, browser/store/never-touch pages, and unsupported types remain browser-owned.
A worker wake that misses method evidence also falls back safely.

Interception uses `DownloadItem.finalUrl` and a sanitized basename of the suggested
filename. The filename listener calls `suggest()` promptly and does not delay the
original. Auto candidates are anonymous and session-only. Login-protected and
one-time fixtures therefore retain their original browser transfer when replay
fails. Matching metadata is not mathematical proof of identical server content;
a server that lies about representations cannot be universally detected. There
is no claim to reproduce arbitrary authenticated requests.

## Architecture and persistence

```mermaid
flowchart TD
  UI["Visible manager / toolbar"] -->|"Gestures + commands"| SW["Service-worker broker"]
  Events["Download events / alarms"] --> SW
  SW -->|"Queue + handoff identifiers"| DB["IndexedDB"]
  SW -->|"Validated commands"| Host["Offscreen host"]
  Host --> Engine["Dedicated transfer worker"]
  Engine -->|"Range streams"| URL["Chosen download URL"]
  Engine -->|"Positional writes + flush"| OPFS["OPFS staging"]
  Engine -->|"Checkpoints"| DB
  Host -->|"State-transition wakeups"| SW
  Host -->|"Progress BroadcastChannel"| UI
  UI -->|"Gesture + streamed copy"| Output["Chosen output folder"]
```

The dedicated worker is required for `FileSystemSyncAccessHandle` positional OPFS
writes. Its offscreen host uses the `WORKERS` reason so closing the manager does
not itself stop transfers. A Web Lock excludes duplicate engines. The service
worker can sleep: queue entries, attempts, retry deadlines and handoff IDs are
persisted; completion/failure state transitions wake it. Progress uses BroadcastChannel,
not a keepalive heartbeat. `chrome.alarms` handles retry and schedule wakeups.

Checkpoints snapshot progress, flush bytes, then commit IndexedDB. Uncommitted
bytes may be downloaded again. Resume validates strong ETag/Last-Modified, size,
Range support and staging size; changed/evicted/unverifiable data restarts. Hashing
uses bundled `@noble/hashes` in an ordered disk pass with bounded buffers. Neither
the worker nor offscreen document is immortal.

| Data                                                                           | Storage and lifetime                                                     |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Preferences, optional feature toggles, schedule timestamps                     | `chrome.storage.local`                                                   |
| Queue states, attempts/deadlines, download/segment records, browser output IDs | IndexedDB                                                                |
| Download bytes                                                                 | OPFS until explicit cancellation/removal                                 |
| Full URL for a new default/session-only job                                    | Live worker memory; only its origin is stored in the job record          |
| Pending context-menu URL / grabbed resource list                               | Trusted `chrome.storage.session`, memory-only; consumed by the manager   |
| Interception request-method evidence                                           | Bounded service-worker memory, up to 512 entries with 60-second validity |
| Explicitly remembered public URL                                               | IndexedDB, only after the user confirms it contains no tokens/secrets    |
| Cookies/auth headers/request bodies                                            | Never extracted, logged, or stored by PageForge                          |

Session-only records retain file/segment metadata and staging but redact the full
URL and response validators before persistence. After worker loss, Resume is disabled
for these records; remove and add the URL again. Cookie-assisted requests must be
session-only and never auto-resume after restart. A completed private file can still
be exported. Filenames, byte counts and hashes remain local metadata, not encrypted
by PageForge. Existing Phase 2 records retain their earlier URL-storage behavior;
remove any old record containing a sensitive URL. Do not mark secret URLs durable.

| Path                    | Responsibility                                                             |
| ----------------------- | -------------------------------------------------------------------------- |
| `src/downloads/`        | Probe/segments/flow control, OPFS/IDB, hashing and export                  |
| `src/integration/`      | Handoff decisions, method evidence, queue, schedules, batch/link filtering |
| `src/background/`       | Sender/host checks, optional browser APIs, queue broker, alarm recovery    |
| `src/offscreen/`        | Worker host, progress and terminal-state notifications                     |
| `src/ui/`               | Manager, integration controls, previews, grants, output actions            |
| `tests/integration/`    | Handoff safety, queue/backoff/restart, privacy, schedules, batch bounds    |
| `tests/browser-engine/` | Real worker/OPFS/IDB, cookie fixture, queue recovery, memory regression    |
| `tests/e2e/`            | Packaged browser API integration; manual-environment fallback when blocked |

## Permissions and privacy

| Permission                               | Required or optional             | Why and latest request point                                                                         |
| ---------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `storage`                                | Required, existing               | Local settings, trusted session state; no sync                                                       |
| `activeTab`                              | Required, existing               | Toolbar gesture authorizes panel or link scan of the current page                                    |
| `scripting`                              | Required, existing               | Packaged isolated panel and explicit URL-only link scan                                              |
| `offscreen`                              | Required, existing               | Dedicated OPFS worker host using `WORKERS`                                                           |
| `downloads`                              | Optional, existing; expanded use | Browser save/fallback or enabling interception; observe/cancel eligible originals, show saved output |
| `webRequest`                             | **New, optional**                | Requested when enabling interception; nonblocking method evidence only, no headers/body capture      |
| `contextMenus`                           | **New, optional**                | Requested when enabling Download with PageForge                                                      |
| `alarms`                                 | **New, optional**                | Requested when setting a schedule or enabling automatic failed-job retries                           |
| `downloads.open`                         | **New, optional**                | Requested by Enable file opening; a separate Open file gesture invokes the OS                        |
| `http://*/*`, `https://*/*` declarations | Optional hosts, existing         | Add/Resume, selected batch, or Grant host requests only the selected scheme/hostname(s)              |

Chrome host grants cover all paths and ports of the scheme/hostname. No host is
granted at install; these grants cause no automatic page injection. The broker
rechecks grants and never-touch policy before starting queued work. Revocation or
never-touch changes pause queue work, but cannot recall bytes already in flight.
Optional permissions may be revoked in the browser's extension settings.

No `cookies`, `tabs`, `unlimitedStorage`, native messaging, or blocking webRequest
permission is requested. The panel and explicit scan use existing activeTab access.
Scan visits at most 20,000 main-document elements, ignores forms and page text,
and reads resource URLs only. Regex filtering runs in a disposable local worker
with a one-second timeout. No remote code, eval, external fonts, or analytics ship.

Default fetch omits credentials and referrers and rejects redirects. The optional
session-cookie mode uses browser-managed `credentials: include` on the granted
host, subject to SameSite/partition/browser settings. It does not read cookie values
or reconstruct custom Authorization/CSRF headers or POST bodies. For a failed manual
job, Try browser download explicitly requests the browser's own GET flow; that is
not a guarantee that a one-time or POST request can be reconstructed. Native browser
history/security handling remains controlled by Chrome/Edge.

## Test results and limitations

Phase 3 results and exact manual checks are in [docs/PHASE-3.md](docs/PHASE-3.md).
Unit/contract, preview, real worker/queue/cookie/OPFS, and generated 500 MiB memory
checks ran here. Full packaged-extension startup remains blocked by the execution
sandbox's Chromium profile-socket restriction; its tests are supplied but not
claimed passed. Phase 1/2 user acceptance does not automatically accept Phase 3.

- **DRM streams cannot be downloaded.** No Widevine/EME bypass, encrypted-stream
  handling, site extractor, HLS/DASH parser, or ffmpeg module is included.
- **True IDM-level capability/speed requires the optional native helper.** Phase 11
  is not started. More segments may not help; see the measured Phase 2 benchmark.
  Conservative interception can consume more bandwidth than the browser alone.
- **Scheduling is best effort.** Browser must run; alarms can be delayed. On restart,
  schedules require re-arming unless auto-resume is enabled. No machine wakeup or
  OS background service exists. Lowering job/connection limits lets active work drain.
- **Recovery has limits.** Private URLs are intentionally not restartable. Public
  resume trusts server validators; coarse Last-Modified or a dishonest server may
  require a trusted expected hash. Browser closure or extension reload interrupts work.
- **Storage is finite.** OPFS is quota-managed and may be evicted. Exports need space
  for staging plus output. The application does not buffer the whole file, but
  browser/OS caches are outside its direct control. Global rate limiting paces
  consumed bytes; TCP/browser prefetch can burst.
- **Output APIs differ.** Folder picker requires a visible click and randomizes the
  output suffix; keep the manager open during export. Folder-picked files have no
  Chrome download ID, so Open/Show controls apply only to browser-saved files.
  Browser-save fallback remains capped at 32 MiB. Removing staging keeps exported files.
- **Collection is bounded.** No iframe/shadow-root traversal or automatic infinite
  page scrolling. Sizes may be unknown or encoded transfer sizes. Batch supports
  one ascending numeric range per line, at most 200 URLs; IPv6 literals are not
  supported by its bracket-pattern parser. Queue/storage admission can fail partway
  through a batch; already committed jobs remain visible and recoverable.
- **Site modules break when sites change.** They are future best-effort helpers,
  not DRM modifications. DNR will have quotas/unsupported syntax; no blocker ships now.
- Future userscripts require explicit trust and the `chrome.userScripts` world;
  imported code's network/DOM policy must be resolved before Phase 6.
- Chrome 120+ is the manifest baseline. Actual Chrome/Edge, older builds, managed
  policies, permission prompts, context menus and OS dialogs require manual checks.
- Store approval is not guaranteed for the full roadmap's breadth. Review
  single-purpose and user-code policies before distribution; do not bypass them.
- Users are responsible for site terms and copyright law. No authentication,
  paywall, or access-control bypass is provided.

## Primary implementation references

- [Downloads API and event/metadata limits](https://developer.chrome.com/docs/extensions/reference/api/downloads)
- [Observational webRequest](https://developer.chrome.com/docs/extensions/reference/api/webRequest)
- [Alarms persistence and sleep behavior](https://developer.chrome.com/docs/extensions/reference/api/alarms)
- [Optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions)
- [Extension storage and cookies](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies)
- [Offscreen WORKERS reason](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- [OPFS sync access handles](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemSyncAccessHandle)
- [File System Access gestures](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access)
- [Service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Store single-purpose policy](https://developer.chrome.com/docs/webstore/program-policies/quality-guidelines-faq)

Complete Phase 3 manual acceptance before authorizing Phase 4.
