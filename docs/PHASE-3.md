# Phase 3 — Download integration

Delivered 2026-12-09. **Phase 3 implementation complete; Chrome/Edge acceptance is
still pending. Phase 4 was subsequently implemented; its acceptance is also pending.** The user reported Phase 2 acceptance
complete on Chrome and Edge, including the manual checklist, `npm run check`,
`test:engine-browser`, `test:memory`, and `test:e2e`. That gate is now ticked in
`PLAN.md`; no Phase 2 failures were reported.

## Acceptance audit — 2026-12-10

**PENDING — USER ACTION REQUIRED.** Full extension-capable Chromium launch is
**BLOCKED** here before assertions by the profile-singleton socket restriction.
No personal Chrome or Edge result is inferred. The earlier delivery results below
are historical; current results and fixes are in [ACCEPTANCE-AUDIT.md](ACCEPTANCE-AUDIT.md).
Phase 5 remains unauthorized.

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

No Phase 4 blocking code, site extractor, native helper, or media sniffer was added in the original Phase 3 delivery. Phase 4 was implemented later.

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

## Original Phase 3 delivery results — historical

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

## Numbered Chrome and Edge acceptance procedure

Run every case below twice, once in a disposable **Chrome** profile and once in a
separate disposable **Edge** profile. The actual-result fields intentionally start
NOT TESTED; automated mocks/DOM harnesses are not results of these manual steps.
Record browser version, OS, time, observed result/error and PASS/FAIL/BLOCKED for each.
Use only generated fixture files; they are not valid ZIP/media files despite their names.

1. Build from the audited source: `npm ci`, `npm run check`, `npm run package`.
2. In terminal A run `npm run fixtures:range`. Leave it running on port 4180.
3. In terminal B run `npm run dev -- --port 5175 --strictPort`. Leave it running.
   Do not run the automated browser-engine suite while terminal A occupies port 4180;
   that suite owns its own Range fixture server.
4. Chrome: open `chrome://extensions`, enable Developer mode, Load unpacked → `dist`.
   Edge: open `edge://extensions`, enable Developer mode, Load unpacked → the same
   `dist` folder in the separate profile. Record version 0.4.0 and any extension errors.
   On updates click Reload on the extension card and reload extension/site tabs.
5. Pin PageForge and use its **real toolbar popup** for activeTab tests. Opening
   `popup.html` in a normal tab does not grant activeTab. Open Downloads and Blocker
   using their navigation links. Keep the browser's Downloads page available
   (`chrome://downloads` or `edge://downloads`).
6. Fixture aliases in the cases: **D** = `http://127.0.0.1:4180`; **B** =
   `http://127.0.0.1:5175/tests/fixtures/blocker-manual.html`. Replace `D` in URLs with
   the full origin, not the literal letter. Reload B after changing protection.
7. Use a disposable profile for crashes/restarts. Close all its windows and disable
   that profile's background-app setting for a complete browser exit; verify no
   processes for that profile remain. Never kill an unrelated working profile.
   A browser exit can independently interrupt its own downloads. For service-worker
   sleep tests close DevTools (it keeps workers alive), wait at least 45 seconds,
   then reopen the toolbar. Use the extension card's Inspect service worker link only
   for the explicitly listed diagnostic commands, then close that inspector.

To read state without changing it, the **extension service-worker DevTools console**
can run `await chrome.permissions.getAll()` and `await chrome.alarms.getAll()`.
The manager's DevTools → Application → IndexedDB → `pageforge-downloads-v1` → `jobs`
shows persisted segment maps; OPFS files are under `pageforge-downloads/<job-id>.part`.
Do not paste real account URLs or secrets into these fixtures or reports.

### P3-01. Fresh install and idle privacy

**Preconditions:** Fresh disposable profile; no PageForge grants; fixture servers running.

**Action:** Open Downloads, Settings and Blocker; inspect permission list and Network panels. Download D/downloads/fixture.zip in the browser with interception OFF.

**Expected:** No automatic candidate or list request; original completes. Required permissions stay storage/activeTab/scripting/offscreen. Interception, auto-resume and global blocker are OFF on a fresh profile.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-02. Grant denial and approval

**Preconditions:** No loopback host grant; interception OFF.

**Action:** Add D/file?size=1048576&key=p3-grant; decline host prompt. Repeat and approve. Check granted origins in Downloads → Granted download hosts.

**Expected:** Decline starts no job/request; approval grants only the chosen scheme/hostname (all ports/paths), and the manual download completes.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-03. Segments, limits and SHA-256

**Preconditions:** Loopback granted. Set Global limit 512 KiB/s and Connections per host 2; Apply limits.

**Action:** Add D/file?size=8388608&mode=slow&key=p3-segments with Connections 4 and Compute SHA-256. Inspect four progress bars and D/stats. After progress, set Global limit 0.

**Expected:** Four non-overlapping segments; client per-host cap applies including probes; final size 8,388,608 bytes and a 64-hex hash. No speed-gain claim; server socket counters can lag client release.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-04. 200 fallback, unknown size and 416

**Preconditions:** No active jobs; global rate unlimited.

**Action:** For each mode ignore, unknown, reject, head-405, late-ignore, late-416 add D/file?size=1048576&mode=MODE&key=p3-MODE with hashing. Also add D/file?size=0&key=p3-empty.

**Expected:** Ignore/unknown/reject/head-405/late-ignore finish safely; non-range sources use one stream, unknown size resolves at EOF. Persistent late-416 fails after bounded recheck, not an infinite loop. Empty file completes with the empty SHA-256.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-05. Pause, resume, cancel and two-manager race

**Preconditions:** Set 512 KiB/s; add a remembered D/file?size=16777216&mode=slow&key=p3-pause.

**Action:** After >1 MiB received click Pause; inspect saved offsets. Open a second manager. Resume, then issue Pause/Cancel from the two pages. Inspect OPFS/record.

**Expected:** Pause retains durable offsets; Resume validates before using them. Cancel is final, active requests settle and staging is removed; no later stale resume resurrects cancelled bytes.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-06. Dropped connection and permanent failure

**Preconditions:** Global rate unlimited.

**Action:** Add D/file?size=8388608&mode=drop&key=p3-drop with hashing. Separately add D/downloads/protected.zip without cookie mode/login.

**Expected:** Dropped transfer retries and has a valid final hash; 401 is shown clearly and is not an automatic retry loop. Original browser transfers, if any, are unaffected.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-07. Changed ETag and missing staging

**Preconditions:** Remember URL, Compute SHA-256, 512 KiB/s; use D/file?size=16777216&mode=slow&key=p3-changed.

**Action:** Pause after >1 MiB; visit D/control?key=p3-changed&version=2; Resume. Repeat with a new key and, while paused, remove only that fixture part file in the manager DevTools console: `(await (await navigator.storage.getDirectory()).getDirectoryHandle('pageforge-downloads')).removeEntry('COPIED-FIXTURE-JOB-ID.part')`, replacing COPIED-FIXTURE-JOB-ID with that paused fixture's exact IndexedDB jobs ID; Resume.

**Expected:** Changed validators or missing/short staging force a clean restart rather than mixing bytes. Final hash matches a fresh download of the same version. No broad deletion of unrelated records.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-08. Expected-hash mismatch and export refusal

**Preconditions:** No active job.

**Action:** Add D/file?size=1024&key=p3-badhash with Compute SHA-256 and Expected SHA-256 set to 64 zeroes.

**Expected:** Job fails with SHA-256 mismatch. Save to folder / Browser save are unavailable; the incorrect file is not marked completed.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-09. 500 MiB and folder export

**Preconditions:** Enough free space for staging plus exported file; 0 rate; server version 1 for new key.

**Action:** Add D/file?size=524288000&key=p3-large with hashing and Remember URL. On completion click Save to folder, first cancel the picker, then choose an empty test folder. Keep manager open.

**Expected:** Size 524,288,000; hash 2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5. Picker cancel preserves staging; successful export streams to a unique name. Browser-save button is disabled above 32 MiB. Verify exported SHA using Get-FileHash -Algorithm SHA256 in PowerShell.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-10. Small browser export, open and removal

**Preconditions:** Completed 1 MiB generated fixture.

**Action:** Click Browser save, decline optional downloads permission first, then approve/retry. Save the file; click Show in folder; enable file opening and click Open file. Remove local copy afterward.

**Expected:** Decline does not lose staging; approval saves a uniquely named copy. Show/Open refer to that browser download ID; OS may have no association for generated data. Removing staging leaves exported files untouched. Folder-picked outputs have no browser download ID.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-11. Default restart and manager closure

**Preconditions:** Interception OFF, auto-resume OFF; remembered slow 16 MiB job, 512 KiB/s.

**Action:** Close manager during progress, reopen to verify continued transfer. Then fully exit/restart the disposable browser during a new partial transfer; reopen Downloads.

**Expected:** Manager closure alone does not stop offscreen work. Browser restart restores partial job/queue paused with durable bytes; no automatic network transfer. Deliberate Resume validates and completes.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-12. Crash, extension reload and auto-resume

**Preconditions:** Enable auto-resume; remembered active/waiting jobs plus one individually paused job and one private session-only job.

**Action:** Terminate only the disposable browser/profile mid-transfer, relaunch. Separately click Reload extension mid-transfer. Observe jobs before manually resuming.

**Expected:** Only eligible remembered jobs may auto-resume; individually paused and private jobs stay paused. No duplicate engine lock or mixed checkpoints. Private missing URLs require remove/re-add; exported completed staging remains available.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-13. Expired schedule at restart — audit regression

**Preconditions:** Auto-resume enabled; remembered jobs; 128 KiB/s. Pause all BEFORE setting times, as Pause all clears them.

**Action:** Schedule Start two minutes ahead and Stop three minutes ahead, approve alarms. Exit browser before Start. Relaunch after Stop; record D/stats request count for that key before exit and compare it after relaunch, before adding anything else.

**Expected:** Missed Stop wins before any queued resume/request. Repeat with Start still two minutes in the future at restart: no transfer may start before that time. Queue stays paused and expired times clear. This must not merely start then pause a transfer.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-14. Live schedule, re-arm and retry deadline

**Preconditions:** Remembered paused queue; auto-resume OFF; no stale times.

**Action:** Set Start two minutes ahead and Stop four minutes ahead, Save/approve alarms, leave browser running. Confirm start/stop. Repeat after browser restart with auto-resume OFF; re-arm via Save. Enable transient retries, stop fixture server during a slow job, then restart server after job failure.

**Expected:** Start/stop uses local browser time; sleep/load may delay alarms. Restart without auto-resume requires re-arming. Transient queue retry has at most 3 attempts and persisted backoff; 401/checksum failures do not loop. Manual Pause all clears scheduled times.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-15. Interception opt-in and excluded requests

**Preconditions:** Fresh browser download history; no loopback host grant; interception OFF.

**Action:** Enable Intercept eligible downloads and approve downloads/webRequest; decline first in a fresh profile to verify refusal. Trigger D/downloads/fixture.zip without host grant. Grant host, then test File extensions pdf only, minimum 9 MiB, excluded domain example.test, and never-touch 127.0.0.1 one at a time.

**Expected:** Unapproved, ungranted or excluded transfers stay entirely browser-owned. No candidate starts. Restore zip/1–10240 MiB/blank domains and remove local never-touch entry for following cases.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-16. Redirected handoff: never cancel early

**Preconditions:** Interception ON, loopback granted, eligible defaults; no other transfers.

**Action:** On D/fixture-page click Redirected public file. Watch both manager and browser Downloads; refresh manager state during probing/downloading/verifying. Inspect original finalUrl via worker console chrome.downloads.search({}).

**Expected:** Candidate uses /downloads/fixture.zip and server-suggested.zip. Original remains active until replacement has full matching size/type, hash, successful final flush/close and durable commit. If original wins, it remains complete and candidate is discarded. A cold-worker missed GET observation may safely leave it browser-owned; it is not evidence of successful handoff.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-17. Protected and one-time original preservation

**Preconditions:** Interception ON; no stale fixture one-time state.

**Action:** Visit D/fixture-login, then D/fixture-page → Cookie file. Restart Range server, then click One-time file once. Also try D/downloads/fixture.zip?token=fixture-only.

**Expected:** Browser originals complete; anonymous/one-time candidate failure cannot cancel them. Query-bearing URL remains browser-owned. No cookies/headers/POST bodies are captured or persisted. Restart server again before repeating this case in the other browser.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-18. Interception interruption and permission removal

**Preconditions:** Interception ON; active partial candidate and original.

**Action:** Reload extension or remove loopback host permission while candidate is still partial. In a separate run stop the Range server mid-transfer; restart it and inspect both histories.

**Expected:** PageForge never pauses originals and never cancels them because its candidate failed or lost authorization. The browser itself can fail when its server/browser stops; record that separately. No browser file/history erase occurs.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-19. Session-only URL and cookie privacy

**Preconditions:** Default Remember URL unchecked.

**Action:** Add D/file?size=16777216&mode=slow&key=p3-private&token=fixture-secret, pause; inspect durable jobs. Reload extension. Visit D/fixture-login and manually add D/downloads/protected.zip with Try browser-managed cookies enabled.

**Expected:** Persisted job URL is origin-only, URL-missing flag true, validators removed; no fixture-secret, cookie value or auth header in durable records. Private Resume is disabled after worker loss. Cookie mode forces session-only, and succeeds only if browser cookie policy permits; otherwise clear failure and explicit browser fallback, no credential workaround.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-20. Queue concurrency and retry controls

**Preconditions:** Pause all; concurrency 2; auto-resume OFF; clear prior test jobs.

**Action:** Preview four D/file?size=16777216&mode=slow&key=p3-q1 through q4 URLs; Remember these URLs; add selected. Resume all, pause one job, Pause all, restart, then Resume all. Use Retry failed only on a failed fixture.

**Expected:** At most two active jobs (probing/downloading/verifying); queue and individual pause states survive. Defaults stay paused after restart. Retry targets failed eligible records; revoke host and verify no restart without new grant.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-21. 50-pattern batch and bounds

**Preconditions:** Pause all and fewer than 150 stored records.

**Action:** Paste D/batch/file[001-050].jpg in Batch URLs & grabbed links, Preview batch; deselect two, then reselect and Add selected. Try [001-201], descending [050-001], two ranges, invalid scheme, and duplicate lines.

**Expected:** Preview shows exactly 50 zero-padded selected URLs before admission. Invalid/over-cap input rejected before download. Duplicate URLs deduplicate. No hidden admission without preview; committed jobs survive restart. Remove fixture jobs afterward.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-22. Grab all links and hostile regex

**Preconditions:** D/fixture-page active; interception OFF; queue paused.

**Action:** Invoke real toolbar → Grab all links. Filter Link extensions jpg; preview/select; use regex file0[0-1][0-9], then invalid regex (. Do not click Add until reviewing.

**Expected:** 50 JPG targets initially; selection/filtering works, invalid regex reports an error. No transfer until Add selected, no speculative HEAD requests for sizes, no form values/text collected. Only main document and bounded scan are supported.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-23. Context menu and grants

**Preconditions:** Enable context-menu setting; D/fixture-page active.

**Action:** Right-click File 1 → Download with PageForge. Repeat after removing loopback grant. On B add an image/media element pointing to D/file using DevTools and test image/media context menus. Try never-touch 127.0.0.1 afterward.

**Expected:** Granted URL queues session-only; ungranted URL opens manager for explicit approval. Never-touch/browser/store/blob targets are refused. Context-menu action respects paused queue.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P3-24. Authorization, search and blocker coexistence

**Preconditions:** Several completed fixture records; Phase 4 enabled with custom ||127.0.0.1/file*$xmlhttprequest.

**Action:** Search filename and select the video/audio/docs/archives/programs/other categories. Add D/file?size=1048576&key=p3-with-blocker from manager. Revoke host, attempt Resume; add 127.0.0.1 never-touch and retry.

**Expected:** Search/category are local. Extension-origin download is exempt from its own DNR blocks. Revocation/never-touch blocks new queued starts and pauses work; no unauthorized regrant. Restore settings after the case.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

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
Phase 3 and Phase 4 browser acceptance remain pending. Phase 5 is not authorized.

## Final browser acceptance continuation

The historical results above are preserved. Use the new
[47-case tracker](FINAL-BROWSER-ACCEPTANCE.md),
[Windows PowerShell guide](WINDOWS-ACCEPTANCE.md), and
[current verification report](FINAL-VERIFICATION.md) for the continuation from c29ced3.
Both browser acceptance gates remain pending; Phase 5 is not authorized.
