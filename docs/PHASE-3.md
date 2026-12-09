# Phase 3 — Download integration

Delivered 2026-12-09. **Phase 3 implementation complete; Chrome/Edge acceptance is
still pending. Phase 4 is not started.** The user reported Phase 2 acceptance
complete on Chrome and Edge, including the manual checklist, `npm run check`,
`test:engine-browser`, `test:memory`, and `test:e2e`. That gate is now ticked in
`PLAN.md`; no Phase 2 failures were reported.

## What was built

1. **Interception, OFF by default.** Download creation/filename listeners, filename
   extension, size and domain filters, existing host grant and never-touch checks.
   Candidate requests use `finalUrl` and the suggested filename's sanitized basename.
   Unknown sizes, query/signed URLs, unsafe/incognito/extension-created downloads,
   and missing/ambiguous GET evidence stay browser-owned.
2. **Context menu.** Opt-in Download with PageForge for links, images, video/audio.
   An already granted target enters the queue as session-only. Otherwise the manager
   receives a memory-only pending URL and requests permission at Add download.
3. **Persistent queue.** IndexedDB state, 1–8 simultaneous jobs, Pause all, Resume all,
   Retry failed, and optional three-attempt queue retries for transient failures
   using exponential backoff/jitter. Retry deadlines survive service-worker sleep.
   Browser restart defaults to paused; auto-resume requires explicit opt-in and a
   durable non-secret URL. Individual pauses are preserved.
4. **Scheduler.** Optional `chrome.alarms` for start/stop and retry wakeups. Stored
   schedules are checked/recreated on worker wake. Browser must run; alarms may be
   delayed. A missed stop wins. After browser restart, schedules need re-arming
   unless auto-resume is enabled. Explicit Pause all clears pending start/stop times.
5. **Grab all links.** Explicit toolbar action using activeTab and isolated execution;
   no automatic content injection. Bounded main-document scan, selectable results,
   extension/regex filtering, and already-observed Resource Timing size hints.
   No HEAD requests merely to discover sizes. Regex runs in a disposable worker.
6. **Batch.** URL lists and one numeric range per line, preserved zero-padding,
   deduplication, at most 200 expanded URLs, preview and selection before adding.
7. **Manager.** Filename-based video/audio/docs/archives/programs/other categories,
   search, queue status, optional-feature controls, grant/revoke hosts, and Open/Show
   actions for browser-saved outputs with a known download ID.
8. **Credentials/privacy.** Explicit browser-managed cookie mode for a session-only
   direct URL, no cookie/header/body extraction. Private full URLs are redacted to
   their origin before IndexedDB writes; private response validators are also omitted.
   These jobs cannot silently resume after their worker/browser session ends.
   Failed manual jobs offer an explicit browser-download request, not guessed POST replay.

No Phase 4 blocking code, site extractor, native helper, or media sniffer was added.

## Safe handoff and the reviewed MV3 limitation

The downloads API exposes metadata, not the original request body/auth headers or
response stream. PageForge must make another request; a successful probe or first
chunk does not prove the entire request is reproducible. The design review raised
that limitation, and work continued with the conservative approach after the user
said to continue.

**The original is never paused or cancelled just because PageForge starts a job.**
It stays running while a candidate completes into durable staging and has SHA-256
computed. Only then, with matching available type/size checks and an original still
active and eligible, is original cancellation requested. Failure, uncertain replay,
revoked permission, a disallowed site, or an original that finishes first keeps the
browser copy and discards the candidate. PageForge never removes the browser's
finished file or erases its download record. This can duplicate network traffic.

An optional observational webRequest listener retains bounded, recent request-method
evidence only while interception is enabled. It asks for no body or header access
and cannot block requests. Missing evidence or a recent non-GET for the same URL
prevents takeover. No claim is made that matching metadata proves two representations
are identical or that arbitrary authenticated requests can be reconstructed.

`onDeterminingFilename` calls `suggest()` exactly once, promptly, without changing
or holding up the original filename. Automatic candidates omit cookies. Auth/one-time
fixtures therefore fall back when their separate request fails. A manually selected
cookie-assisted job uses `credentials: include`, subject to browser policies and
host grants, with no persisted credential values. Redirects in manual engine requests
remain rejected; interception handles a browser-followed redirect via `finalUrl`.

## Permissions and storage changes

All new permissions are **optional** and appear in the [README table](../README.md#permissions-and-privacy):

| Permission              | Request point                              | Scope                                                                                |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `webRequest`            | Enable interception                        | Granted-host request method evidence; no headers, bodies, blocking or media sniffing |
| `contextMenus`          | Enable context menu                        | Link/image/video/audio Download with PageForge action                                |
| `alarms`                | Configure schedule or automatic retries    | Browser-running start/stop/retry wakeups                                             |
| `downloads.open`        | Enable file opening                        | Subsequent explicit Open file gesture on a browser-saved output                      |
| Existing `downloads`    | Enable interception, browser save/fallback | Original-download monitoring/cancellation and browser output actions                 |
| Existing optional hosts | Add/Resume, selected batch, or Grant host  | Exact scheme/hostname; Chrome includes all paths/ports                               |

No `cookies`, `tabs`, `unlimitedStorage`, native messaging or blocking permission was
added. Never-touch and host checks occur again before a queued job starts. The global
job limit and shared per-host connection limit apply together; lowering a limit lets
already-active work drain.

Queue records, retry attempts/deadlines, and handoff **identifiers** live in IndexedDB.
The offscreen host emits state-transition notifications to wake the broker; per-chunk
progress does not keep it alive. Scheduling uses alarms, not a service-worker timer.
Session storage is memory-only and holds pending context/link selections until consumed.

New manager/batch jobs default to session-only URLs. To persist a URL for restart,
the user must affirm that it is public and contains no secrets. Cookie-assisted jobs
are always session-only. A restored private job retains staging but disables Resume
and asks for the URL to be added again. Completed staging remains exportable. Existing
Phase 2 records are not silently deleted; remove any old record with a sensitive URL.

## Exact commands

From the extracted source directory, Node 24 LTS:

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:engine-browser
npm run test:memory
npm run test:preview
npm run test:e2e
npm run package
```

`dist/` is the unpacked extension; `artifacts/pageforge-extension.zip` is its ZIP.
The delivered source archive contains the local Git history through Phase 3. Load
`dist/` in Chrome or Edge Developer mode, or extract the delivered extension ZIP and
load its manifest-containing folder. Rebuild/reload after changes.

Leave this running in a second terminal for manual checks:

```sh
npm run fixtures:range
```

Open `http://127.0.0.1:4180/fixture-page`. It provides a redirecting file, a protected
file, a one-time file, and 50 link targets. The server binds loopback only and generates
file bytes incrementally. Do not expose it publicly.

| Fixture                                    | Behavior                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| `/redirect-download`                       | Redirect to `/downloads/fixture.zip`; browser resolves final URL             |
| `/downloads/fixture.zip`                   | Slow generated 8 MiB attachment, suggested name `server-suggested.zip`       |
| `/fixture-login`                           | Sets a local test-only HttpOnly cookie, no real account                      |
| `/downloads/protected.zip`                 | Requires that test cookie; anonymous candidate receives 401                  |
| `/downloads/once.zip`                      | First full GET works; subsequent probe/request gets 403 until server restart |
| `/downloads/login.zip`                     | Returns HTML 200 to exercise response-type mismatch rejection                |
| `/file?size=524288000&mode=slow&key=large` | Generated 500 MiB file for Phase 2 regressions                               |
| `/stats`                                   | Observed fixture method/range requests and connection counts                 |

The fixture files are generated byte patterns, not usable ZIP archives/images despite
some test filenames. Test size/hash/behavior; do not expect to open them as real media.

## Automated results — ran versus blocked

Environment: Linux; Node **24.22.3**; Playwright **1.65.2**. Browser-worker/preview
checks used lightweight Chromium **158.0.8127.0**. A full extension launch was attempted
with Chromium **156.0.8078.129**.

| Check                             | Actual result                                                                                                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                   | Passed: ESLint/Prettier, strict TypeScript, production build, **113 Vitest tests in 18 files**                                                                                            |
| Incremental layer checks          | Interception/context/queue, then schedule, links, batch and privacy suites were run as implemented; failures in typing/lint were corrected                                                |
| Interception contract tests       | Pass: off-by-default, filters, final URL/name, GET evidence, missing grant, persist-before-start, no early cancellation, original win/failure behavior                                    |
| Queue/scheduler tests             | Pass: concurrency/advancement, durable restart policy, manual pause, transient backoff/attempt cap, private/missing URL refusal, schedule re-arm and missed-stop priority                 |
| `npm run test:engine-browser`     | **5 passed** with the actual worker, IDB and OPFS: Range modes, abrupt recovery/changed ETag, 500 MiB hash/heap bound, cookie/login behavior, durable queue concurrency/recovery          |
| `npm run test:preview`            | **4 passed**, including a 50-URL preview, excessive-pattern rejection, defaults and narrow layout                                                                                         |
| `npm run test:memory`             | Passed: generated 500 MiB transfer plus SHA-256 within the separate Node RSS budget                                                                                                       |
| Visual review                     | Manager inspected at 1440 px and 390 px widths; no horizontal overflow                                                                                                                    |
| Full packaged-extension E2E       | **Blocked at browser initialization**: `socket() failed: Operation not permitted` in Chromium profile setup. Stopped after the first launch failure; no browser API assertion passed here |
| Chrome/Edge Phase 3 manual checks | **Not run here; acceptance pending**                                                                                                                                                      |
| Hosted GitHub Actions             | Existing workflow covers the enlarged suites; **no hosted run claimed**                                                                                                                   |

Eleven packaged-extension tests are supplied, including final-URL interception,
OFF/protected/one-time fallback, durable 50-job batch restart, and explicit link scan.
The scan test was added after confirming the same browser-launch restriction; it
is supplied and unverified here. The test copy grants loopback and the optional APIs
used in automation; the production manifest keeps them optional. Permission prompts,
actual context menus, alarm timing and OS file-opening dialogs require manual checks.

The passing browser harness runs the production transfer worker and queue class with
real IndexedDB/OPFS. It does **not** validate chrome.downloads, offscreen messaging,
webRequest, or chrome.alarms integration. Mocked tests do not replace that acceptance.

### 500 MiB regression observations

File size: 524,288,000 bytes. SHA-256 matched:

```text
2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5
```

| Metric                                              | Measured                         | Budget                         |
| --------------------------------------------------- | -------------------------------- | ------------------------------ |
| Browser worker JS heap + ArrayBuffer storage growth | 12,700,726 bytes (**12.11 MiB**) | <64 MiB                        |
| Browser transfer/hash/check elapsed                 | **12.837 s**                     | 180 s test timeout             |
| Total browser RSS                                   | **Unavailable**, recorded `null` | Never treated as measured zero |
| Node RSS growth                                     | 66,166,784 bytes (**63.10 MiB**) | <192 MiB                       |
| Node transfer/hash elapsed                          | **5.511 s**                      | No speed guarantee             |
| Largest consumed network chunk                      | **65,536 bytes**                 | ≤1 MiB compatibility ceiling   |

Worker heap and Node process RSS have different scopes; neither is a universal
whole-browser memory claim. Sampling can miss peaks; browser/OS caches are outside
worker heap. Raw results: [browser](results/phase3/memory-browser.json) and
[Node](results/phase3/memory-node.json). The earlier [Phase 2 benchmark](PHASE-2.md#measured-benchmark-1-vs-4-vs-8-segments)
remains historical; no fresh Phase 3 throughput benchmark or speed gain is claimed.

## Chrome + Edge manual acceptance checklist

Use a disposable profile, record browser/OS versions and errors, and keep the
fixture server running. Enable optional features explicitly; no real accounts or
third-party copyrighted files are needed.

- [ ] **Default OFF.** Install/update, open integration settings: interception and
      auto-resume are off for a fresh profile. Download the public fixture normally;
      the browser finishes and PageForge creates no candidate. Existing preferences
      survive an update; a previously chosen toggle is not reset automatically.
- [ ] **Opt-in permissions and filters.** Enable interception; approve downloads and
      method observation. Without a loopback host grant, the original must continue.
      Grant `http://127.0.0.1:4180` in Granted download hosts. Test extension, min/max
      size and domain exclusions, plus never-touch. Excluded files remain browser-owned.
- [ ] **Redirect and late handoff.** On the fixture page, click Redirected public file.
      PageForge uses `/downloads/fixture.zip`, displays `server-suggested.zip`, and
      computes SHA-256. Observe that the original is not paused/cancelled during
      probing/partial transfer. If PageForge finishes first, original cancellation
      occurs afterward; if the browser wins, its completed file remains. No duplicate
      completed file should be deleted automatically. A cold-worker missed observation
      may safely leave the entire download browser-owned.
- [ ] **Protected fallback.** Visit `/fixture-login`, then click Cookie file. The browser
      request has its own cookie, while the automatic candidate is anonymous and fails.
      The original must complete. No cookies, original headers or full candidate URL
      should appear in PageForge's durable records or logs.
- [ ] **One-time/uncertain requests.** Restart the fixture server, then click One-time
      file once. Its failed replay must not interrupt the original. Query-bearing URLs,
      missing sizes, known non-GET/POST requests and ungranted final hosts must remain
      browser-owned. A 200 login page with the wrong MIME must not be accepted as an
      intercepted archive. Blob/data downloads are not candidates.
- [ ] **Handoff interruption.** Start a candidate, close the manager, reload the extension,
      or terminate the disposable browser profile mid-transfer. PageForge must never
      strand an original it paused, because it does not pause originals. Browser process
      termination can independently interrupt both transfers; do not claim otherwise.
- [ ] **Context menu.** Enable the feature. Right-click a fixture link, image or HTML5
      media URL. Granted HTTP(S) targets enter the queue; an ungranted target opens the
      manager for a grant. Never-touch/browser/store/blob targets are refused. Check
      that a closed or paused queue remains under its configured controls.
- [ ] **Queue and restart.** Pause all, preview at least four public files, explicitly
      remember their non-secret URLs, and add them. Set concurrency 2, then Resume all:
      at most two jobs run. Pause one, restart the browser: default recovery is paused.
      Resume deliberately. Enable auto-resume, repeat with durable waiting/active jobs:
      eligible jobs may restart; individually paused/private jobs must not. Revoke a host
      grant and verify work pauses and cannot silently restart without authorization.
- [ ] **Retry/backoff.** Use `mode=drop` for transport retry. For queue-level retries,
      enable retry, interrupt the fixture server during a slow job, wait for the engine
      to fail, then restart it. Queue attempts use roughly 22.5–30, 45–60 and 90–120
      second backoffs; alarm minimums may delay them further. After three attempts the
      job stays failed/paused. Checksum mismatch and auth errors must not loop automatically.
- [ ] **Schedule.** Pause all first, add remembered public jobs, choose start about two
      minutes ahead and stop later, save/approve alarms, and leave the browser running.
      Verify start/stop. Close the browser across the window: without auto-resume it
      stays paused and needs re-arming. Sleep past both times: stop wins. Explicit Pause
      all clears the schedule. No exact-time or closed-browser execution is promised.
- [ ] **Grab all links.** On `/fixture-page`, invoke the toolbar popup → Grab all links.
      Filter `jpg`, preview 50 links, uncheck some and add only the selection. Regex
      errors/expensive patterns fail visibly. Size is unknown unless already observed;
      no size-probing requests are made. Scan must not run just by visiting the page.
- [ ] **50-URL batch.** Paste `http://127.0.0.1:4180/batch/file[001-050].jpg`, Preview,
      and verify exactly 50 padded URLs before Add selected. Check URL deduplication,
      reversed ranges, malformed/multiple ranges and >200 expansion rejection. Pause
      before adding if you want to inspect the queue without starting requests.
- [ ] **Session cookies/privacy.** After fixture login, manually add
      `http://127.0.0.1:4180/downloads/protected.zip` with Try browser-managed cookies.
      If the browser permits it, this succeeds; otherwise use the original browser
      flow. Verify session-only enforcement, durable URL redaction and disabled Resume
      after worker/browser restart. The explicit Try browser download button performs
      a fresh browser GET; it cannot recreate a POST or consumed one-time token.
- [ ] **Manager/output/grants.** Search filename/host and filter categories. Save a small
      completed file through Browser save, then Show in folder. Enable file opening
      only on a trusted usable local test file, then Open file. Folder-picker exports
      must not show unsupported browser-ID actions. Revoke grants and check restrictions.
- [ ] **Phase 2 regression.** Repeat the 500 MiB generated file, pause/resume, changed
      ETag, folder save and SHA verification. Remember the non-secret fixture URL if
      testing restart; the default private URL mode intentionally cannot replay it later.
- [ ] **Automation on your machine.** Run every command above, especially full
      `npm run test:e2e`. Report exact failed assertions and browser versions before
      marking Phase 3 acceptance complete.

## Known boundaries

No generic transfer of the original browser response stream; no arbitrary authentication
replay; no automatic takeover of signed/query-bearing downloads; no original cancellation
before complete candidate validation. Local schema checks and header/size checks cannot
prove a dishonest server returned the same representation. Background handoff integration
is unverified here until the packaged tests/manual checks run on a normal browser.

Private URL recovery deliberately needs new input. New private jobs redact full URLs and
validators, but retain filename/segment/hash metadata and staged bytes. Public URL persistence
is an explicit user declaration, not an infallible token-detection algorithm. Browser-managed
cookie policy still applies. No DRM bypass or native helper; no speed gains claimed. Users
remain responsible for site terms and copyright law; future site modules can break.

Phase 3 is committed as `feat: integrate downloads with durable queue and browser workflows (phase 3)`.
Phase 4 remains gated on manual acceptance and new authorization.
