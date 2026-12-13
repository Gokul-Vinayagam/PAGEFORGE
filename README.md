# PageForge

**Your browser, your workspace.** A local Chrome/Edge Manifest V3 extension. No AI,
API keys, accounts, telemetry, remote configuration, remote code, or application
server. Network requests are limited to download URLs the user chooses or explicitly
opts into intercepting, and public filter-list URLs the user explicitly fetches for review. Test servers are development fixtures, not product services.

**Version 0.4.0 · Phase 4 implemented, browser acceptance pending.** Phase 1/2
acceptance passed on the user's Chrome and Edge machines. Phase 3 acceptance is
still unverified; the explicit Phase 4 request authorized proceeding without
silently ticking that gate. See [PLAN.md](PLAN.md) and [docs/PHASE-4.md](docs/PHASE-4.md).
The project now has exactly five phases. The final Phase 5 retains all remaining
editor, userscript, media, site-module, power-tool and polish work; none is started
or authorized. [Full feature scope](docs/FEATURES.md).

**Acceptance audit (2026-12-10): both Phase 3 and Phase 4 remain PENDING.**
Local automated checks pass after the fixes recorded in
[docs/ACCEPTANCE-AUDIT.md](docs/ACCEPTANCE-AUDIT.md). Full extension-capable Chromium
startup is BLOCKED here; Edge/manual browser acceptance is NOT TESTED. Use the
[47-case final tracker](docs/FINAL-BROWSER-ACCEPTANCE.md) and
[Windows PowerShell guide](docs/WINDOWS-ACCEPTANCE.md). The fresh run and narrow
permission-removal fix are recorded in [FINAL-VERIFICATION.md](docs/FINAL-VERIFICATION.md).
Unit tests and browser fixtures do not accept either phase by themselves.

**Repository delivery:** prepared locally; no GitHub repository/release has been
published. See [delivery readiness](docs/DELIVERY-READINESS.md) for fresh versus reused checks.
Repository-wide MIT licensing is proposed, awaiting the owner's exact
copyright-holder confirmation. Existing notices are preserved; this is not a claim
that the whole project is officially MIT-licensed.

[Features](docs/FEATURES.md) · [Architecture](#architecture-and-persistence) ·
[Acceptance](docs/FINAL-BROWSER-ACCEPTANCE.md) · [Contributing](CONTRIBUTING.md) ·
[Security](SECURITY.md) · [Release guide](docs/RELEASING.md) · [Changelog](CHANGELOG.md)

### Screenshots

| View              | Evidence placeholder                                                                |
| ----------------- | ----------------------------------------------------------------------------------- |
| Downloads manager | Real Chrome/Edge screenshot pending; show a generated fixture, never a private URL. |
| Blocker dashboard | Real extension screenshot pending; record browser/build and enabled settings.       |
| Element Zapper    | Real fixture-page screenshot pending; preserve protected form visibility.           |

No generated mockup is presented as a screenshot. Capture these during acceptance;
see [the screenshot checklist](docs/SCREENSHOTS.md).

## Implemented features (browser acceptance pending)

- **Opt-in blocker, OFF by default:** build-time static advertising/tracker starter
  rules; validated dynamic ABP-subset lists; independent network/cosmetic/tracker
  switches; allow/block domains, site exceptions, native popup control on explicitly
  listed hosts, temporary pauses and diagnostics.
- Reversible cosmetic hiding and Shadow DOM Element Zapper: hover, stable selector,
  match-count preview, hide once/permanently/similar and undo. This is the requested
  Phase 4 hiding tool, not the Phase 5 style editor.
- Dedicated blocker dashboard, explicitly fetched/pasted lists, version/hash metadata,
  configuration import/export, and current-tab match snapshots without URL/history logs.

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

The source ZIP includes Git history through Phase 4; it excludes installed
`node_modules`. Rebuild and reload the unpacked extension after code changes.

### Enable the blocker

Open **Blocker** from the toolbar or workspace sidebar. Enable Global protection and
Save protection to activate local declarative rulesets (`enabled: false` by default).
Network protection uses `declarativeNetRequest` without all-sites read access. The two small starter sets contain 12 advertising and 11
tracking/analytics rules. They are original PageForge rules, not full EasyList or
EasyPrivacy snapshots, and have no measured real-world coverage claim.

For cosmetics, add hostnames in **Sites, exceptions & troubleshooting → Cosmetic
sites**, then save and approve the selected hosts. “All HTTP(S) sites” is a separate,
explicit broad grant. Reload the website. Use the toolbar's Element Zapper, Undo page
hiding or Page diagnostics. Never-touch domains are excluded. Popup protection is
separately off by default and affects only **Popup protected sites**, exact hostnames;
exceptions reveal the browser's original popup policy rather than forcing Allow.

Paste a filter list or enter your chosen public list URL, Fetch for review, Validate,
then **Stage supported rules** and Save protection. Rejected lines are displayed and
remain inactive. There are no automatic list fetches, remote configuration or update
alarms. Review/update is manual. Blocked domains can cover malicious redirect hosts
chosen by you; no threat feed, reputation lookup or universal malware detection ships.

Supported ABP subset: `||host^`, anchored host/path patterns with `*`, `@@` exceptions,
resource types, `third-party` / `~third-party`, `domain=`, `match-case`, `##` and `#@#`
cosmetic selectors. No regular-expression network filters, scriptlets, procedural CSS,
remote scripts, header edits or arbitrary redirects. Global/broad selectors are rejected.
See [the exact grammar and limits](docs/PHASE-4.md#supported-filter-subset-and-limits).

The toolbar's **Inspect blocked matches** takes an explicit, current-tab snapshot of
Chrome's available five-minute rule matches. It stores only rule IDs/timestamps in
session memory, displays at most 100, and expires on subsequent reads after five
minutes. It does not retain request URLs, tab URLs, browsing history or lifetime counts.
The badge is Chrome's native action count, not an invented blocked-ad count. API quota
or permission failures are shown; they are never presented as measured zero.

### Development and checks

```sh
npm run dev                  # UI preview only; extension actions are disabled
npm run check                # lint + formatting + Vitest + strict TS + production build
npx playwright install chromium
npm run test:engine-browser   # worker/OPFS/queue/500 MiB + cosmetic/zapper/SPA fixtures
npm run test:memory           # separate generated 500 MiB Node RSS regression
npm run test:preview          # React previews, blocker validation, themes, 50-URL preview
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

### Blocker architecture

`src/blocker/` contains the bounded parser, compiler, policy, separate IndexedDB store,
worker and page controller. `src/background/blocker*.ts` serializes authorized changes
and restores persisted rules after worker wakes. It does not create or depend on the
download offscreen document. The acceptance audit fixes completion visibility in the engine and expired-stop ordering in queue startup; OPFS and transfer algorithms remain intact.

Static rules are compiled from packaged original MIT-licensed source at build time.
Custom/list rules use dynamic DNR updates; temporary exceptions use session DNR rules
and existing optional alarms. Quota errors leave prior rules in place. Cross-class
updates cannot be one Chrome transaction: static blocks are disabled while exceptions
are installed, and failures attempt rollback. A crash can briefly under-block until
reconciliation; no uninterrupted atomic swap is promised.

Blocker configuration/list text is in a separate `pageforge-blocker-v1` IndexedDB;
a small enabled/version timestamp signal uses `chrome.storage.local`. Temporary pauses
and requested diagnostics use trusted `chrome.storage.session`. Reset never touches
queue records, downloads, OPFS files or exported files; existing grants are retained.

Cosmetics use one isolated controller/MutationObserver, 100 ms coalescing, scoped
subtree queries and work budgets. There is no DOM text, password or form-value reading.
A once-per-second in-page URL comparison catches SPA navigation without patching
history APIs; only configuration messages leave the page, not the compared URL.
Hiding is reversible, form/main-content containers are guarded, and consent/overlay
cleanup is separately opt-in. These guards cannot prove arbitrary websites will work.

## Permissions and privacy

| Permission                               | Required or optional             | Why and latest request point                                                                                                                                                                                                                          |
| ---------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                | Required, existing               | Local settings, trusted session state; no sync                                                                                                                                                                                                        |
| `activeTab`                              | Required, existing               | Toolbar gesture authorizes panel/link scan and current-tab blocker inspection/zapper                                                                                                                                                                  |
| `scripting`                              | Required, existing               | Existing page tools plus opt-in, registered isolated cosmetic script                                                                                                                                                                                  |
| `offscreen`                              | Required, existing               | Dedicated OPFS worker host using `WORKERS`                                                                                                                                                                                                            |
| `downloads`                              | Optional, existing; expanded use | Browser save/fallback or enabling interception; observe/cancel eligible originals, show saved output                                                                                                                                                  |
| `webRequest`                             | Optional, existing               | Requested when enabling interception; nonblocking method evidence only, no headers/body capture                                                                                                                                                       |
| `contextMenus`                           | Optional, existing               | Requested when enabling Download with PageForge                                                                                                                                                                                                       |
| `alarms`                                 | Optional, existing               | Download schedule/retries as before; additionally five-minute blocker pauses for automatic restoration                                                                                                                                                |
| `downloads.open`                         | Optional, existing               | Requested by Enable file opening; a separate Open file gesture invokes the OS                                                                                                                                                                         |
| `declarativeNetRequest`                  | **Required** (Chrome MV3)        | Required by Chrome/Edge MV3 whenever static `declarative_net_request.rule_resources` are declared; starter rulesets stay disabled (`enabled: false`) until Global protection is saved on, without reading request bodies or requiring all-host access |
| `contentSettings`                        | **New, optional**                | Save enabled popup protection; only native popup settings on explicitly listed hosts                                                                                                                                                                  |
| `http://*/*`, `https://*/*` declarations | Optional hosts, existing         | Downloads as before; additionally chosen list fetches and explicitly enabled cosmetic sites (DNS grants include subdomains)                                                                                                                           |

Chrome host grants cover all paths and ports of the scheme/hostname. No host is
granted at install; automatic cosmetic injection occurs only after separately enabling it for selected sites. The broker
rechecks grants and never-touch policy before starting queued work. Host, downloads,
webRequest or alarms revocation and never-touch changes conservatively pause queue work,
but cannot recall bytes already in flight. Removing only blocker (`contentSettings`), context-menu or
file-opening API permissions does not interrupt otherwise-authorized transfers.
Optional permissions may be revoked in the browser's extension settings.
Because Chrome/Edge MV3 requires `declarativeNetRequest` in `permissions` for static `rule_resources` (`ads`/`trackers`), it cannot be declared as an optional permission; the blocker remains off by default (`enabled: false`) until explicitly saved on. Revoking an optional blocker permission (`contentSettings` or site hosts) disables only that feature during reconciliation without blocking restoration
of the remaining authorized protection.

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

Phase 4 results and separate Chrome/Edge checklists are in [docs/PHASE-4.md](docs/PHASE-4.md).
The Phase 3 record remains in [docs/PHASE-3.md](docs/PHASE-3.md).
Unit/contract, preview, real worker/queue/cookie/OPFS, and generated 500 MiB memory
checks ran here. Full packaged-extension startup remains blocked by the execution
sandbox's Chromium profile-socket restriction; its tests are supplied but not
claimed passed. Phase 1/2 user acceptance does not automatically accept Phase 3.

- **DRM streams cannot be downloaded.** No Widevine/EME bypass, encrypted-stream
  handling, site extractor, HLS/DASH parser, or ffmpeg module is included.
- **True IDM-level capability/speed requires the optional native helper.** The optional helper in final Phase 5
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
  not DRM modifications. The blocker has a deliberately narrow grammar and quotas, not full uBlock/ABP parity.
- Future userscripts require explicit trust and the `chrome.userScripts` world;
  imported code's network/DOM policy must be resolved before Phase 5B.
- Chrome 120+ is the manifest baseline. Actual Chrome/Edge, older builds, managed
  policies, permission prompts, context menus and OS dialogs require manual checks.
- Store approval is not guaranteed for the full roadmap's breadth. Review
  single-purpose and user-code policies before distribution; do not bypass them.
- Users are responsible for site terms and copyright law. No authentication,
  paywall, or access-control bypass is provided.

Additional blocker limits: 5,000 dynamic rules including safety exceptions, at most
200 accepted cosmetic rules, 12 lists / 8 MiB aggregate text, and 2 MiB per fetched
list. Oversized configurations are rejected, not silently truncated. Main-document
cosmetics only; no iframe/shadow-root traversal. Rules matching more than 100 elements
in a scanned subtree are skipped; at most 500 elements are hidden. Mutation bursts
can exhaust the 100-root backlog; diagnostics flag work limits. Native selector calls
are not preemptible, so the 16 ms scheduling budget is not a hard CPU guarantee.
Cookie hiding does not make consent choices. Cosmetic exceptions/undo restore page
styles; network exceptions require reload to retry requests already blocked.

## Primary implementation references

- [DNR rules, quotas, matching and activeTab diagnostics](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)
- [Native popup content settings](https://developer.chrome.com/docs/extensions/reference/api/contentSettings)
- [Registered isolated content scripts](https://developer.chrome.com/docs/extensions/reference/api/scripting)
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

Complete the outstanding Phase 3 and Phase 4 acceptance checklists before authorizing Phase 5.
