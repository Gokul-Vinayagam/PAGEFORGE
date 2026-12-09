# Phase 2 — Download engine

Delivered 2026-12-09. Phase 1 acceptance is ticked in `PLAN.md` based on the user's
Chrome + Edge manual checks and successful `npm run test:e2e`; no failures were
reported. Phase 2 implementation is complete with the manual acceptance gate below
still open. **Phase 3 is not started.**

## What was built

1. **Planner:** HEAD then actual `Range: bytes=0-0` probe, 1–16 contiguous segments,
   200 fallback, valid 416 empty-file handling/nonempty full-stream fallback,
   missing Content-Length, unsupported HEAD, and strict Content-Range checks.
   Parallel ranges require a usable strong ETag or Last-Modified validator.
2. **Engine:** bounded streamed fetch, exact offset/length validation, retries
   (three retries after the first attempt) with exponential backoff and jitter,
   pause/resume/cancel, global rate limiter, per-host cap and global 16-request cap.
   Header timeout is 15 seconds; idle-body timeout is 30 seconds. Concurrent
   commands for one job are serialized. Retry counters and errors are visible.
3. **Storage/export:** validated IndexedDB job/segment records; positional OPFS
   writes; flush-before-commit checkpoints; user-gesture folder selection and
   streamed copying. Optional `chrome.downloads` save for staged files ≤32 MiB,
   with object-URL/listener cleanup. No creation or filename interception.
4. **Recovery:** interrupted records reopen paused without network activity.
   Resume compares validators, length, Range support, and staged length. Changed,
   evicted, or unverifiable files restart from zero; a persistent invalid response
   fails instead of combining unrelated bytes. Flush failure invalidates offsets.
5. **SHA-256:** locally bundled incremental implementation, a second ordered disk
   pass, optional expected digest. A mismatch is a failure and blocks export.
6. **Manager:** manual URL form, host grant at Add/Resume, 1–16 connections,
   checksum input, global limits, per-segment/overall progress, speed, ETA,
   pause/resume/cancel/remove, folder save, and explicit error messages.
7. **Tests:** generated Range fixture with fallback, rejection, changed version,
   dropped connection and slow modes; actual browser worker/IDB/OPFS tests;
   500 MiB memory regression and 1/4/8-segment benchmark scripts.

No interception, context menus, grab-all-links, URL patterns, job queue, scheduler,
media sniffing, site modules, blocker, or page editor was added.

## Why the worker and offscreen document are necessary

`FileSystemSyncAccessHandle` is only available in dedicated workers. One worker
owns the OPFS handle for each job and writes segments at explicit offsets using
64 KiB buffers. It also runs the streaming hash. A Web Lock prevents duplicate
engine ownership. The offscreen document hosts this worker with the concrete
`WORKERS` reason so closing the manager does not itself stop a transfer.

The service worker only authorizes and routes commands. Progress travels through
BroadcastChannel, not service-worker keepalive messages. The offscreen host uses
only `chrome.runtime`; a folder picker is invoked first in the visible manager's
click handler. No picker, permission prompt, or UI is attempted offscreen.

Neither process is immortal. A checkpoint snapshots offsets, flushes OPFS, and
then commits IndexedDB with strict transaction durability. Checkpoints occur on
roughly 1 MiB/one second of writes and state transitions. Lost uncommitted bytes
are fetched again. Worker/browser restart requires reopening the manager and
clicking Resume; it never silently resumes network activity at startup.

The [README permission table](../README.md#permissions-and-privacy) explains the new
required `offscreen` permission, optional `downloads`, and optional HTTP(S) host
declarations. A host grant covers its scheme, all ports and paths. No cookies,
original auth/referrer headers, or credentials are replayed; redirects fail with
guidance to paste the final direct URL. This phase implements public direct files.

## Exact commands

From the source folder with Node 24 LTS:

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:engine-browser
npm run test:memory
npm run test:preview
npm run test:e2e
npm run benchmark
npm run package
```

`npm run package` writes `artifacts/pageforge-extension.zip`; `npm run build` writes
`dist/`. Extract the ZIP before Load unpacked. Reload the extension after rebuilding.
The supplied source archive contains the Phase 1 and Phase 2 Git commits.

For manual work, leave this command running in a second terminal:

```sh
npm run fixtures:range
```

The fixture binds only `127.0.0.1:4180`. It generates bytes on demand; no 500 MiB
fixture file is held in RAM. `/stats` shows observed requests, active connections,
and their peak. `/control?key=NAME&version=2` changes both bytes and validator for
that key. A server restart resets all keys to version 1. Do not expose this test
server publicly. It is not an application-server dependency.

Optional benchmark settings (POSIX shell; set equivalent environment variables
in PowerShell):

```sh
BENCHMARK_MIB=64 BENCHMARK_TRIALS=5 npm run benchmark
```

To select an installed full Chromium instead of the Playwright download:

```sh
PAGEFORGE_CHROMIUM_PATH=/absolute/path/to/chromium npm run test:e2e
```

## Automated results — what actually ran

Execution environment: Linux, Node **24.22.3**, npm **11.21.3**, Playwright **1.65.2**.
Browser engine/preview tests ran with Chromium **158.0.8127.0** (lightweight build).
The full extension launch was attempted with Chromium **156.0.8078.129**.

| Check                                 | Result and coverage                                                                                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                       | Passed: ESLint, Prettier, 91 Vitest tests in 10 files, strict TypeScript, production builds                                                                                                                 |
| Planner layer                         | 8 tests passed before engine work: splits, probes, fallback, 416, validators                                                                                                                                |
| Fetch/storage layers                  | Incremental suites passed before manager integration; final suite includes rate/cap sharing, concurrent controls, restart, dropped connections, flush ordering/failure, IDB reopen                          |
| Export and broker boundaries          | Passed: manager-only sender/host policy, offscreen reason; picker-before-storage, streaming output, collision/truncation refusal, permission denial, 32 MiB cap, hash-failure refusal, URL/listener cleanup |
| `npm run test:engine-browser`         | 3 passed: production worker + real IDB/OPFS across seven server modes; abrupt worker termination/recovery and changed ETag; generated 500 MiB + correct SHA-256 and heap budget                             |
| `npm run test:memory`                 | Passed: separate generated 500 MiB Node/disk-adapter transfer + correct SHA-256 within RSS budget                                                                                                           |
| `npm run test:preview`                | 3 passed: honest preview, theme, narrow-layout controls; manager also visually inspected at desktop/mobile sizes with no horizontal overflow                                                                |
| `npm run benchmark`                   | Completed 27 transfers: 32 MiB, three trials for each 1/4/8-segment setting in three scenarios                                                                                                              |
| Packaged-extension Playwright         | **Blocked before assertions**: `socket() failed: Operation not permitted` in Chromium profile initialization. Stopped after the first launch failure. No extension API integration pass is claimed here     |
| Chrome/Edge Phase 2 manual acceptance | **Not run here**; checklist below                                                                                                                                                                           |
| Hosted GitHub Actions                 | Configuration updated; **not run on a hosted runner**                                                                                                                                                       |

Seven packaged-extension tests are supplied, including offscreen manager routing,
continued progress after closing the manager, and download recovery after a full
browser restart. They use a disposable test build with only loopback host access.
They do not bypass production permission prompts. The newly added full-browser
recovery test is supplied for the user's/CI environment; the launch restriction
prevents running it here. The passing browser-worker harness is not an extension
API or permission-dialog substitute. Folder/export APIs have mocked contract tests;
the actual dialogs and disk destination must be checked manually.

## Generated 500 MiB memory test

File size: **524,288,000 bytes** (500 MiB). Version 1 expected SHA-256:

```text
2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5
```

| Measurement                                                   | Observed                           | Regression budget                                           |
| ------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| Browser dedicated-worker JS heap + ArrayBuffer storage growth | 12,707,074 bytes = **12.12 MiB**   | <64 MiB                                                     |
| Browser worker peak measured heap + backing storage           | 13,461,069 bytes = **12.84 MiB**   | Growth budget above                                         |
| Browser test transfer + hash/check elapsed                    | **12.803 s**                       | 180 s overall test timeout                                  |
| Browser total process-tree RSS                                | **Unavailable**, recorded `null`   | Checked <256 MiB growth only where the counter is available |
| Node process RSS growth                                       | 67,403,776 bytes = **64.28 MiB**   | <192 MiB                                                    |
| Node peak RSS                                                 | 132,112,384 bytes = **125.99 MiB** | Growth budget above                                         |
| Node transfer + hash elapsed                                  | **5.734 s**                        | No speed guarantee                                          |
| Largest consumed network chunk in both runs                   | **65,536 bytes**                   | ≤1 MiB compatibility ceiling                                |

Browser CDP samples the dedicated worker's used JS heap plus ArrayBuffer backing
storage every 100 ms; a probe failure fails the test. Node samples process RSS every
10 ms, including the local server, disk adapter, fake IndexedDB, and hash. These
metrics have different scopes and must not be compared as total browser memory.
Sampling can miss brief peaks; browser/OS network and disk caches are outside the
worker heap measurement. An unavailable RSS counter is never reported as zero/pass.

The engine recycles BYOB buffers after writes finish and uses a 64 KiB hash buffer.
A legacy reader path rejects chunks above 1 MiB. The test checks bounded memory for
this 500 MiB workload; it does not claim arbitrary file sizes, zero-copy OS behavior,
or a universal browser-memory ceiling. OPFS quota and free disk space still apply.

Raw observations: [memory-browser.json](results/memory-browser.json) and
[memory-node.json](results/memory-node.json).

## Measured benchmark: 1 vs 4 vs 8 segments

32 MiB per transfer, three trials each, per-host limit 16, global speed limit off,
checksum off. Timing includes probe/transfer/checkpoints. Each cell is median
**seconds / MiB per second**, calculated from the recorded trials.

| Local server scenario                               | 1 segment      | 4 segments     | 8 segments     |
| --------------------------------------------------- | -------------- | -------------- | -------------- |
| Fast loopback                                       | 0.180 / 177.64 | 0.094 / 339.31 | 0.097 / 328.81 |
| 5 ms delay per 64 KiB, independently per connection | 2.684 / 11.92  | 0.672 / 47.61  | 0.347 / 92.20  |
| Shared 8 MiB/s server bandwidth ceiling             | 4.112 / 7.78   | 4.008 / 7.98   | 4.006 / 7.99   |

These are measurements of the production TypeScript engine with a Node positional
file adapter and fake IndexedDB, **not** a browser/OPFS or Internet throughput
benchmark. The final benchmark ran without concurrent browser or memory tests.
Fast-loopback trials are short and noisy; eight segments were slightly worse than
four by median. More connections help the artificial per-connection delay case,
but four-to-eight gives essentially no improvement under the shared ceiling. The
small one-to-four shared-cap difference includes probe/checkpoint overhead and
noise; it is not evidence of a general download speed gain. Servers can impose
rate limits or reject concurrent ranges. Raw trials: [benchmark.json](results/benchmark.json).

## Manual acceptance checklist

Use a disposable Chrome profile and then Edge, load `dist/`, and leave the fixture
server running. Record browser/OS versions, observed results, and any errors.
There is no need to visit a third-party site or download a copyrighted test file.

- [ ] **Large file + folder output.** Add
      `http://127.0.0.1:4180/file?size=524288000&mode=slow&key=large`, choose 8
      segments and SHA-256 with the expected hash above. Set per-host cap to 8.
      Verify visible segment progress, 500 MiB completion and matching hash.
      Click Save to folder, select a test folder, and keep the manager open.
      Confirm saved file size/hash independently and a unique filename. Browser
      save must be disabled for this file. Cancel a folder picker and verify the
      staged copy is retained. Repeat save to confirm no overwrite.
- [ ] **Pause/resume.** Add the large URL with a fresh key and global limit 1024
      KiB/s. After several MiB, Pause: counts stop, status becomes paused. Resume:
      probe occurs and existing ranges continue, ending with the correct hash.
      Reset limit to 0 afterward. Retry with `mode=ignore`: it must restart cleanly
      from zero after a pause, rather than append the full response to old bytes.
- [ ] **Close manager / sleeping service worker.** Start a slow large transfer,
      close the manager, and leave the browser open for at least 45 seconds. Do
      not keep service-worker DevTools open. Reopen Downloads and verify progress.
      This checks the real offscreen host; no open manager/SW is required to transfer.
- [ ] **Kill browser mid-download.** Start a fresh slow large file with limit 1024,
      wait for several MiB, then terminate all processes of the disposable browser
      profile. Restart, open Downloads: job is paused and no requests resume
      automatically. Click Resume, reset limit to 0, and verify size/hash. Repeat
      with normal browser Exit and with extension Reload. Do not use your only
      working browser profile for a forced-termination test.
- [ ] **Changed file on server.** Add
      `http://127.0.0.1:4180/file?size=33554432&mode=slow&key=changed`, enable SHA
      but leave expected digest blank. Pause after progress, open
      `http://127.0.0.1:4180/control?key=changed&version=2` in a tab, then Resume.
      The manager should explain a clean restart. Final first byte is `02` and
      the SHA differs from version 1. Compare with a fresh version-2 download;
      never accept mixed old/new segments. Keep the server alive for this check.
- [ ] **Fallback/error fixtures.** Add 8 MiB files with `mode=ignore`, `unknown`,
      `reject`, `drop`, `last-modified`, `no-validator`, and `late-ignore`, each with
      a fresh key. Verify correct completion/hash; unknown size is indeterminate
      until EOF; non-range/no-validator files use one stream. `size=0&mode=range`
      completes empty. `mode=late-416` fails after bounded re-probe instead of looping.
      `http://127.0.0.1:4180/redirect` fails with direct-URL guidance.
- [ ] **Shared limits.** Set global limit 1024 KiB/s and host cap 2. Start two
      fresh slow 32 MiB files, 8 requested segments each. Aggregate steady rate is
      approximately 1 MiB/s (initial network buffering can burst); `/stats` active
      data requests remain ≤2. Lowering a cap allows existing requests to drain.
      Restore cap 6 and limit 0. Inspect `/stats` after restarting the fixture
      server if you need a fresh peak counter.
- [ ] **Small browser save.** Complete an 8 MiB file. Click Browser save: deny the
      optional permission once, then allow it and choose a destination. Verify
      downloaded size/hash and that an ordinary download elsewhere is not intercepted.
      A cancelled/interrupted save retains staging. Keep this manager tab open.
- [ ] **Hash failure/cancel/removal.** Supply 64 zeroes as expected SHA for a fresh
      nonempty file. It must fail and expose no save actions. Cancel an active job:
      requests stop and staging is removed. Remove its record. Removing a completed
      local copy must leave an already exported file unchanged.
- [ ] **Permissions and exclusions.** Deny a new host grant: nothing starts. Grant
      only the requested scheme/host, then revoke it in extension settings: active
      work pauses; Resume needs a grant again. Add `127.0.0.1` to never-touch:
      active work pauses and Add/Resume is blocked. Remove that test exclusion.
      Existing browser/store/banking restrictions and Phase 1 panel controls remain.
- [ ] **Storage failure and eviction.** In a disposable profile, pause a job and
      remove its OPFS staging file using DevTools storage tools; resume should
      restart cleanly. If storage is full/quota-limited, verify an actionable error,
      free space/remove old jobs, and retry. Do not clear your normal profile data.
- [ ] **Automation in your environment.** Run `npm run check`,
      `npm run test:engine-browser`, `npm run test:memory`, `npm run test:preview`,
      and `npm run test:e2e`. Report any failed assertion rather than marking the
      gate complete based only on the UI tests.

For an exported file in PowerShell:

```powershell
(Get-Item 'C:\your-test-folder\file-xxxxxxxx').Length
Get-FileHash 'C:\your-test-folder\file-xxxxxxxx' -Algorithm SHA256
```

On Linux/macOS use `wc -c` and `sha256sum` / `shasum -a 256` on the actual output path.

## Known boundaries

Public direct HTTP(S) files only; no cookie/auth replay or redirect following.
Range resume relies on truthful server validators; Last-Modified is less precise
than a strong ETag. Exports retain staging and need extra disk space. OPFS can be
evicted; offscreen can terminate; active read throttling cannot control all TCP
prefetch. The 32 MiB fallback is intentionally bounded. No DRM bypass, no guaranteed
speed gains, and no native helper is included. Site modules will break when sites
change, and users remain responsible for site terms and copyright law.

Phase 2 is delivered as a single commit,
`feat: add persistent segmented download engine (phase 2)`, after these checks.
Phase 3 remains gated on manual acceptance and explicit authorization.
