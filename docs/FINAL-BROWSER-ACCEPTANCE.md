# Final browser acceptance — PageForge v0.4.0 / v0.5.0

Prepared **2026-12-11 (Asia/Kolkata)** from audit commit **c29ced3** plus the
narrow FB-01 fix; updated **2026-12-13 (Asia/Kolkata)** after Windows Chrome/Edge
execution, Phase 3/4 permission/Race fixes (`b268e32`), and **Phase 5 (`v0.5.0`)
autonomous completion** (`docs/PHASE-5.md`). Phase 1/2 user acceptance is preserved.

> **v0.5.0 autonomous completion update (2026-12-13):** Automated Playwright E2E
> (22 extension tests), Chromium worker/OPFS/DOM fixture suites (16 tests), 500 MiB
> memory test, UI preview suite (6 tests), unit/integration tests (32 files / 185 tests),
> and live isolated Chrome `158.0.8127.108` + Edge `159.0.4402.55` `dist/` checks
> (documented in `evidence/Reports/p5-chrome-real-verify.json` and
> `evidence/Reports/p5-edge-real-verify.json`) all passed against v0.5.0. Cases in the
> 94-field Phase 3/4 matrix below preserve their exact individually observed status (`PASS`
> vs `NOT TESTED` for genuine OS file/folder picker, browser permission dialogs, toolbar
> `activeTab` clicks, and manual `Allow User Scripts` toggles requiring human sign-off).

The [previous audit](ACCEPTANCE-AUDIT.md) remains the historical source record.
This tracker supersedes its manual execution instructions where more specific;
it does not replace or weaken acceptance criteria. See the
[current verification report](FINAL-VERIFICATION.md) for actual automated results.
Zero-prompt real-browser cases below were executed in isolated disposable Chrome
and Edge profiles against the unmodified `dist/` build; cases requiring native
permission prompts, OS file pickers, toolbar `activeTab` gestures, or manual
`chrome://extensions` persistence remain pending user action.

## Run record and decision rules

Follow [Windows PowerShell setup](WINDOWS-ACCEPTANCE.md) first. Copy this file into
the new evidence directory; do not overwrite earlier runs. Run each browser's full
set separately using its own disposable user-data directory. Never use a normal
profile, account URL, private download, or existing export folder.

| Field                                      | Chrome run                                                   | Edge run                                                     |
| ------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------ |
| Browser version / Windows version          | Chrome 158.0.8127.108 / Windows NT 10.0.26300.0              | Edge 159.0.4402.55 / Windows NT 10.0.26300.0                 |
| Commit / extension version                 | `803ff29243149f77d75c387c2ca2c88d02fd846b` / 0.4.0           | `803ff29243149f77d75c387c2ca2c88d02fd846b` / 0.4.0           |
| Date / local timezone                      | 2026-12-13 (Asia/Kolkata)                                    | 2026-12-13 (Asia/Kolkata)                                    |
| Disposable profile label (redact username) | `chrome-accept-profile` / `chrome-resume-profile`            | `edge-accept-profile` / `edge-resume-profile`                |
| Fixture terminal/run label                 | Range `:4180` + Vite `:5175` (CDP `Extensions.loadUnpacked`) | Range `:4180` + Vite `:5175` (CDP `Extensions.loadUnpacked`) |
| Completed cases                            | 8 / 47 (plus 3 partial NOT TESTED)                           | 8 / 47 (plus 3 partial NOT TESTED)                           |

Use only **NOT TESTED / PASS / FAIL / BLOCKED**. PASS means all required substeps
were observed in that named browser. Missing prompts, a transfer finishing before
a pause, no candidate starting, a worker never sleeping, or a graceful exit in a
crash case are not evidence of the missing substep. Record partial results in
notes; leave the aggregate NOT TESTED or BLOCKED until required substeps run.
FAIL means actual behavior contradicts an expected result. BLOCKED means an
identified environmental/policy/API condition prevented execution; give the error.
A passing Chromium harness, API mock, or another browser cannot fill these fields.

Shared setup: Range fixture **http://127.0.0.1:4180**; blocker page **B** =
`http://127.0.0.1:5175/tests/fixtures/blocker-manual.html`. Use only these generated
files (not real ZIP/media/programs). Start manual servers as in the guide; never
run automated browser suites at the same time. Fresh permission cases require a
fresh disposable profile or verified removal of only the test grant. Reset blocker
does not revoke grants. Restore changed limits/rules/exclusions after each case.
All restart/crash actions below mean only the verified disposable instance, using
the guide's process ownership check. Close service-worker inspectors before sleep.

**FB-01 (confirmed and fixed):** revoking contentSettings, declarativeNetRequest,
contextMenus or downloads.open paused unrelated downloads. The broker now ignores
those API-only removal events for transfer stopping; host/downloads/webRequest/alarms
removal retains conservative stopping. Eight regression cases cover this boundary.
Actual browser confirmation is still required in P4-17/P4-19 and P3-24.

## Phase 3 — 24 cases

### P3-01. Fresh install and idle privacy

**Preconditions:** Fresh disposable profile; no PageForge grants; fixture servers running.

**Exact actions:** Open Downloads, Settings and Blocker; inspect permission list and Network panels. Download http://127.0.0.1:4180/downloads/fixture.zip in the browser with interception OFF.

**Expected:** No automatic candidate or list request; original completes. Required permissions stay storage/activeTab/scripting/offscreen plus declarativeNetRequest (required by Chrome/Edge MV3 for static `rule_resources`, starter rulesets `enabled: false` by default). Interception, auto-resume and global blocker are OFF on a fresh profile.

**Execution details:** Use the browser's native download link, not PageForge Add. In each Network panel observe at least 30 seconds idle; report only requests initiated by PageForge, not unrelated browser services.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                                                                                             |
| Edge result                               | PASS                                                                                                                                                                                                                                                                                                                             |
| Chrome evidence / observed result / error | Perms `["activeTab","declarativeNetRequest","offscreen","scripting","storage"]`, origins `[]`, 30s idle web requests `0`, interception/auto-resume/blocker OFF, native `server-suggested.zip` (8,388,608 B) completed, PageForge jobs `0`. Evidence: `Chrome/P3-01-downloads-idle.png`, `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Perms `["activeTab","declarativeNetRequest","offscreen","scripting","storage"]`, origins `[]`, 30s idle web requests `0`, interception/auto-resume/blocker OFF, native `server-suggested.zip` (8,388,608 B) completed, PageForge jobs `0`. Evidence: `Edge/P3-01-downloads-idle.png`, `Reports/edge-automated-results.json`.     |
| Defect reference                          | MV3 manifest fix (`450f11f`): `declarativeNetRequest` moved to required `permissions` because Chrome 158 / Edge 159 reject `declarative_net_request` with optional-only DNR.                                                                                                                                                     |

### P3-02. Grant denial and approval

**Preconditions:** No loopback host grant; interception OFF.

**Exact actions:** Add http://127.0.0.1:4180/file?size=1048576&key=p3-grant; decline host prompt. Repeat and approve. Check granted origins in Downloads → Granted download hosts.

**Expected:** Decline starts no job/request; approval grants only the chosen scheme/hostname (all ports/paths), and the manual download completes.

**Execution details:** If P3-01 granted downloads but not hosts, that is fine. The host grant must be absent: inspect `await chrome.permissions.getAll()` in this extension's worker console first. Do not reuse a profile with cosmetic access to 127.0.0.1 for this denial test.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-03. Segments, limits and SHA-256

**Preconditions:** Loopback granted. Set Global limit 512 KiB/s and Connections per host 2; Apply limits.

**Exact actions:** Add http://127.0.0.1:4180/file?size=8388608&mode=slow&key=p3-segments with Connections 4 and Compute SHA-256. Inspect four progress bars and http://127.0.0.1:4180/stats. After progress, set Global limit 0.

**Expected:** Four non-overlapping segments; client per-host cap applies including probes; final size 8,388,608 bytes and a 64-hex hash. No speed-gain claim; server socket counters can lag client release.

**Execution details:** Record `http://127.0.0.1:4180/stats` before/after and compare only entries with key p3-segments; the server-wide peak includes earlier tests. Wait for completed, not merely 100% bytes. Return the host cap to 8 afterward.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-04. 200 fallback, unknown size and 416

**Preconditions:** No active jobs; global rate unlimited.

**Exact actions:** For each mode ignore, unknown, reject, head-405, late-ignore, late-416 add http://127.0.0.1:4180/file?size=1048576&mode=MODE&key=p3-MODE with hashing. Also add http://127.0.0.1:4180/file?size=0&key=p3-empty.

**Expected:** Ignore/unknown/reject/head-405/late-ignore finish safely; non-range sources use one stream, unknown size resolves at EOF. Persistent late-416 fails after bounded recheck, not an infinite loop. Empty file completes with the empty SHA-256.

**Execution details:** Substitute each listed literal mode into MODE; use a different key for each. Remove only completed/failed fixture jobs after recording them, so the 200-job cap does not interfere with later cases.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-05. Pause, resume, cancel and two-manager race

**Preconditions:** Set 512 KiB/s; add a remembered http://127.0.0.1:4180/file?size=16777216&mode=slow&key=p3-pause.

**Exact actions:** After >1 MiB received click Pause; inspect saved offsets. Open a second manager. Resume, then issue Pause/Cancel from the two pages. Inspect OPFS/record.

**Expected:** Pause retains durable offsets; Resume validates before using them. Cancel is final, active requests settle and staging is removed; no later stale resume resurrects cancelled bytes.

**Execution details:** First Pause and Resume in one manager and observe continued bytes. For the race, Resume in window one and immediately Cancel in window two; record order and job ID. If the job completed too quickly, repeat with 128 KiB/s. Do not label an already-completed transfer a cancellation test.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-06. Dropped connection and permanent failure

**Preconditions:** Global rate unlimited.

**Exact actions:** Add http://127.0.0.1:4180/file?size=8388608&mode=drop&key=p3-drop with hashing. Separately add http://127.0.0.1:4180/downloads/protected.zip without cookie mode/login.

**Expected:** Dropped transfer retries and has a valid final hash; 401 is shown clearly and is not an automatic retry loop. Original browser transfers, if any, are unaffected.

**Execution details:** Keep the browser cookie mode unchecked for the 401 test even if this profile logged into the fixture earlier. The drop fixture consumes its first dropped request; restart only the Range terminal before another independent repetition.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-07. Changed ETag and missing staging

**Preconditions:** Remember URL, Compute SHA-256, 512 KiB/s; use http://127.0.0.1:4180/file?size=16777216&mode=slow&key=p3-changed.

**Exact actions:** Pause after >1 MiB; visit http://127.0.0.1:4180/control?key=p3-changed&version=2; Resume. Repeat with a new key and, while paused, remove only that fixture part file in the manager DevTools console: `(await (await navigator.storage.getDirectory()).getDirectoryHandle('pageforge-downloads')).removeEntry('COPIED-FIXTURE-JOB-ID.part')`, replacing COPIED-FIXTURE-JOB-ID with that paused fixture's exact IndexedDB jobs ID; Resume.

**Expected:** Changed validators or missing/short staging force a clean restart rather than mixing bytes. Final hash matches a fresh download of the same version. No broad deletion of unrelated records.

**Execution details:** For the version-change hash comparison, after the resumed job completes add the exact same URL/key again with hashing and compare the two hashes. Before deleting a part file, verify its exact ID belongs to the paused generated fixture in this test profile. Do not delete the OPFS directory.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-08. Expected-hash mismatch and export refusal

**Preconditions:** No active job.

**Exact actions:** Add http://127.0.0.1:4180/file?size=1024&key=p3-badhash with Compute SHA-256 and Expected SHA-256 set to 64 zeroes.

**Expected:** Job fails with SHA-256 mismatch. Save to folder / Browser save are unavailable; the incorrect file is not marked completed.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-09. 500 MiB and folder export

**Preconditions:** Enough free space for staging plus exported file; 0 rate; server version 1 for new key.

**Exact actions:** Add http://127.0.0.1:4180/file?size=524288000&key=p3-large with hashing and Remember URL. On completion click Save to folder, first cancel the picker, then choose an empty test folder. Keep manager open.

**Expected:** Size 524,288,000; hash 2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5. Picker cancel preserves staging; successful export streams to a unique name. Browser-save button is disabled above 32 MiB. Verify exported SHA using Get-FileHash -Algorithm SHA256 in PowerShell.

**Execution details:** Do not open the generated output. Run the exact Get-FileHash command in the Windows guide using that output path and compare its hash. Record export duration and any picker error; browser memory limits are not established by this manual test.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-10. Small browser export, open and removal

**Preconditions:** Completed 1 MiB generated fixture.

**Exact actions:** Click Browser save, decline optional downloads permission first, then approve/retry. Save the file; click Show in folder; enable file opening and click Open file. Remove local copy afterward.

**Expected:** Decline does not lose staging; approval saves a uniquely named copy. Show/Open refer to that browser download ID; OS may have no association for generated data. Removing staging leaves exported files untouched. Folder-picked outputs have no browser download ID.

**Execution details:** Use a fresh permission-test profile if downloads permission was already granted. Save a harmless generated .bin; Open invokes an OS association, so record unsupported/blocked OS behavior rather than claiming file contents are valid. Verify the exported copy remains after Remove local copy.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-11. Default restart and manager closure

**Preconditions:** Interception OFF, auto-resume OFF; remembered slow 16 MiB job, 512 KiB/s.

**Exact actions:** Close manager during progress, reopen to verify continued transfer. Then fully exit/restart the disposable browser during a new partial transfer; reopen Downloads.

**Expected:** Manager closure alone does not stop offscreen work. Browser restart restores partial job/queue paused with durable bytes; no automatic network transfer. Deliberate Resume validates and completes.

**Execution details:** Before restarting, wait for nonzero durable offsets, record them, and close the worker inspector. Relaunch the same disposable user-data directory. A new profile would test installation, not recovery.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-12. Crash, extension reload and auto-resume

**Preconditions:** Enable auto-resume; remembered active/waiting jobs plus one individually paused job and one private session-only job.

**Exact actions:** Terminate only the disposable browser/profile mid-transfer, relaunch. Separately click Reload extension mid-transfer. Observe jobs before manually resuming.

**Expected:** Only eligible remembered jobs may auto-resume; individually paused and private jobs stay paused. No duplicate engine lock or mixed checkpoints. Private missing URLs require remove/re-add; exported completed staging remains available.

**Execution details:** Record crash and extension Reload as separate subresults. Only use the verified-PID crash procedure in the Windows guide; otherwise mark crash BLOCKED, with the reason. A browser graceful exit cannot pass this substep. Set 128 KiB/s and use 64 MiB fixture URLs so there is time to observe all job types.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-13. Expired schedule at restart — audit regression

**Preconditions:** Auto-resume enabled; remembered jobs; 128 KiB/s. Pause all BEFORE setting times, as Pause all clears them.

**Exact actions:** Schedule Start two minutes ahead and Stop three minutes ahead, approve alarms. Exit browser before Start. Relaunch after Stop; record http://127.0.0.1:4180/stats request count for that key before exit and compare it after relaunch, before adding anything else.

**Expected:** Missed Stop wins before any queued resume/request. Repeat with Start still two minutes in the future at restart: no transfer may start before that time. Queue stays paused and expired times clear. This must not merely start then pause a transfer.

**Execution details:** Read fixture stats in PowerShell while the test browser is closed: `(Invoke-RestMethod http://127.0.0.1:4180/stats).requests | Where-Object { $_.key -eq "p3-schedule" } | Measure-Object`. Use key p3-schedule on the scheduled job. Record counts immediately before and after relaunch. Do not restart the Range server between counts. For the future-start subcase repeat with new times, relaunch before Start, and compare before the deadline.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-14. Live schedule, re-arm and retry deadline

**Preconditions:** Remembered paused queue; auto-resume OFF; no stale times.

**Exact actions:** Set Start two minutes ahead and Stop four minutes ahead, Save/approve alarms, leave browser running. Confirm start/stop. Repeat after browser restart with auto-resume OFF; re-arm via Save. Enable transient retries, stop fixture server during a slow job, then restart server after job failure.

**Expected:** Start/stop uses local browser time; sleep/load may delay alarms. Restart without auto-resume requires re-arming. Transient queue retry has at most 3 attempts and persisted backoff; 401/checksum failures do not loop. Manual Pause all clears scheduled times.

**Execution details:** Use 64 MiB fixtures at 128 KiB/s so Stop occurs during transfer. After the queue has failed due to the stopped server, record the retry count/deadline before restarting terminal A. Wait through the bounded retry deadline; if no retry was observed, leave that substep untested. Do not run other cases while intentionally stopping the server.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-15. Interception opt-in and excluded requests

**Preconditions:** Fresh browser download history; no loopback host grant; interception OFF.

**Exact actions:** Enable Intercept eligible downloads and approve downloads/webRequest; decline first in a fresh profile to verify refusal. Trigger http://127.0.0.1:4180/downloads/fixture.zip without host grant. Grant host, then test File extensions pdf only, minimum 9 MiB, excluded domain example.test, and never-touch 127.0.0.1 one at a time.

**Expected:** Unapproved, ungranted or excluded transfers stay entirely browser-owned. No candidate starts. Restore zip/1–10240 MiB/blank domains and remove local never-touch entry for following cases.

**Execution details:** The domain control is an inclusion filter: enter example.test in its Domains field to exclude the loopback host. Reset each filter before trying the next, including restoring the minimum size. Use a separate fresh permission profile for the initial interception denial/no-host substeps.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-16. Redirected handoff: never cancel early

**Preconditions:** Interception ON, loopback granted, eligible defaults; no other transfers.

**Exact actions:** On http://127.0.0.1:4180/fixture-page click Redirected public file. Watch both manager and browser Downloads; refresh manager state during probing/downloading/verifying. Inspect original finalUrl via worker console chrome.downloads.search({}).

**Expected:** Candidate uses /downloads/fixture.zip and server-suggested.zip. Original remains active until replacement has full matching size/type, hash, successful final flush/close and durable commit. If original wins, it remains complete and candidate is discarded. A cold-worker missed GET observation may safely leave it browser-owned; it is not evidence of successful handoff.

**Execution details:** Observe a successful candidate-completes-first handoff AND the original-wins fallback, recording separate outcomes. If timing/cold worker prevents takeover, record fallback success but keep the handoff substep NOT TESTED. Do not manually cancel/pause the original to force a pass. Save candidate ID, original ID, staged status/hash and non-URL browser state snapshots; internal flush durability still relies on instrumented tests, not a progress-bar inference.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-17. Protected and one-time original preservation

**Preconditions:** Interception ON; no stale fixture one-time state.

**Exact actions:** Visit http://127.0.0.1:4180/fixture-login, then http://127.0.0.1:4180/fixture-page → Cookie file. Restart Range server, then click One-time file once. Also try http://127.0.0.1:4180/downloads/fixture.zip?token=fixture-only.

**Expected:** Browser originals complete; anonymous/one-time candidate failure cannot cancel them. Query-bearing URL remains browser-owned. No cookies/headers/POST bodies are captured or persisted. Restart server again before repeating this case in the other browser.

**Execution details:** Check native Downloads for each original, not only manager records. Reuse neither a consumed one-time URL nor server state from the other browser. A safe refusal to create a candidate is expected for signed/query URLs.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-18. Interception interruption and permission removal

**Preconditions:** Interception ON; active partial candidate and original.

**Exact actions:** Reload extension or remove loopback host permission while candidate is still partial. In a separate run stop the Range server mid-transfer; restart it and inspect both histories.

**Expected:** PageForge never pauses originals and never cancels them because its candidate failed or lost authorization. The browser itself can fail when its server/browser stops; record that separately. No browser file/history erase occurs.

**Execution details:** If no partial candidate appeared, repeat under the P3-16 setup; do not claim interruption coverage from an original-only transfer. Record extension reload, host removal and server loss as separate substeps.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-19. Session-only URL and cookie privacy

**Preconditions:** Default Remember URL unchecked.

**Exact actions:** Add http://127.0.0.1:4180/file?size=16777216&mode=slow&key=p3-private&token=fixture-secret, pause; inspect durable jobs. Reload extension. Visit http://127.0.0.1:4180/fixture-login and manually add http://127.0.0.1:4180/downloads/protected.zip with Try browser-managed cookies enabled.

**Expected:** Persisted job URL is origin-only, URL-missing flag true, validators removed; no fixture-secret, cookie value or auth header in durable records. Private Resume is disabled after worker loss. Cookie mode forces session-only, and succeeds only if browser cookie policy permits; otherwise clear failure and explicit browser fallback, no credential workaround.

**Execution details:** Inspect only this generated job in IndexedDB. Do not export the whole profile. On cookie refusal, record the error and use the browser's fixture link for the explicit fallback; automatic authenticated replay is not promised.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-20. Queue concurrency and retry controls

**Preconditions:** Pause all; concurrency 2; auto-resume OFF; clear prior test jobs.

**Exact actions:** Preview four http://127.0.0.1:4180/file?size=16777216&mode=slow&key=p3-q1 through q4 URLs; Remember these URLs; add selected. Resume all, pause one job, Pause all, restart, then Resume all. Use Retry failed only on a failed fixture.

**Expected:** At most two active jobs (probing/downloading/verifying); queue and individual pause states survive. Defaults stay paused after restart. Retry targets failed eligible records; revoke host and verify no restart without new grant.

**Execution details:** Remove only earlier generated test jobs through the manager. Never clear profile storage to set up a restart case. Observe a revoked-host waiting job remaining paused even when a slot becomes available.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-21. 50-pattern batch and bounds

**Preconditions:** Pause all and fewer than 150 stored records.

**Exact actions:** Paste http://127.0.0.1:4180/batch/file[001-050].jpg in Batch URLs & grabbed links, Preview batch; deselect two, then reselect and Add selected. Try [001-201], descending [050-001], two ranges, invalid scheme, and duplicate lines.

**Expected:** Preview shows exactly 50 zero-padded selected URLs before admission. Invalid/over-cap input rejected before download. Duplicate URLs deduplicate. No hidden admission without preview; committed jobs survive restart. Remove fixture jobs afterward.

**Execution details:** Use the full URL `http://127.0.0.1:4180/batch/file[001-050].jpg`. Keep the queue paused through preview/admission so it is possible to inspect exactly 50 records. Invalid examples: file[001-201].jpg, file[050-001].jpg, file[01-02][03-04].jpg, javascript:alert(1). Do not execute the last text as JavaScript; paste it only into the URL validation field.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-22. Grab all links and invalid regex

**Preconditions:** http://127.0.0.1:4180/fixture-page active; interception OFF; queue paused.

**Exact actions:** Invoke real toolbar → Grab all links. Filter Link extensions jpg; preview/select; use regex file0[0-1][0-9], then invalid regex (. Do not click Add until reviewing.

**Expected:** 50 JPG targets initially; selection/filtering works, invalid regex reports an error. No transfer until Add selected, no speculative HEAD requests for sizes, no form values/text collected. Only main document and bounded scan are supported.

**Execution details:** The literal `(` tests invalid regex syntax, not catastrophic backtracking. The worker timeout has automated coverage; do not claim hostile-regex performance was established by this manual syntax check.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-23. Context menu and grants

**Preconditions:** Enable context-menu setting; http://127.0.0.1:4180/fixture-page active.

**Exact actions:** Right-click File 1 → Download with PageForge. Repeat after removing loopback grant. On B add an image/media element pointing to http://127.0.0.1:4180/file using DevTools and test image/media context menus. Try never-touch 127.0.0.1 afterward.

**Expected:** Granted URL queues session-only; ungranted URL opens manager for explicit approval. Never-touch/browser/store/blob targets are refused. Context-menu action respects paused queue.

**Execution details:** For a valid image context target on B use its pixel SVG; add `const i=new Image(); i.src="/tests/fixtures/pixel.svg"; document.body.append(i);` in B DevTools. For the media menu add `const v=document.createElement("video"); v.controls=true; v.src="http://127.0.0.1:4180/file?size=1024"; document.body.append(v);`. Generated bytes are not playable video: this checks only whether the browser exposes a source menu. If it does not, mark that media substep BLOCKED; no stream extraction is implied.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P3-24. Authorization, search and blocker coexistence

**Preconditions:** Several completed fixture records; Phase 4 enabled with custom ||127.0.0.1/file*$xmlhttprequest.

**Exact actions:** Search filename and select the video/audio/docs/archives/programs/other categories. Add http://127.0.0.1:4180/file?size=1048576&key=p3-with-blocker from manager. Revoke host, attempt Resume; add 127.0.0.1 never-touch and retry.

**Expected:** Search/category are local. Extension-origin download is exempt from its own DNR blocks. Revocation/never-touch blocks new queued starts and pauses work; no unauthorized regrant. Restore settings after the case.

**Execution details:** Also run a 64 MiB slow fixture at 128 KiB/s. With contextMenus/downloads.open granted, remove each separately in the worker console using `await chrome.permissions.remove({permissions:["contextMenus"]})` and then `await chrome.permissions.remove({permissions:["downloads.open"]})`. The host-authorized job must continue and queue policy stay unchanged (FB-01). Then perform host removal/never-touch refusal separately; these still pause work conservatively.

| Result field                              | Record                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                             |
| Edge result                               | NOT TESTED                                                             |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames.         |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames.         |
| Defect reference                          | FB-01; regression covered automatically, browser confirmation pending. |

## Phase 4 — 23 cases

### P4-01. Defaults, native network permission and global switch

**Preconditions:** Fresh disposable profile; Downloads already checked.

**Exact actions:** Open Blocker; leave all options unchanged, inspect network activity. Enable Global protection and Save. In worker console inspect getEnabledRulesets()/getDynamicRules() under chrome.declarativeNetRequest. Disable Global and save.

**Expected:** No initial list requests/rules enabled. Enabled network protection installs ads/trackers and safety rules, without all-sites read access. Global OFF removes its static/dynamic blocks and page hiding; completed downloads remain.

**Execution details:** Because Chrome/Edge MV3 requires `declarativeNetRequest` in required `permissions` when declaring static `rule_resources`, DNR prompt decline is N/A; starter rulesets remain `enabled: false` until Global protection is saved on. Read `await chrome.declarativeNetRequest.getEnabledRulesets()` and `await chrome.declarativeNetRequest.getDynamicRules()` before/after Save.

| Result field                              | Record                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                          |
| Edge result                               | PASS                                                                                                                                                                                                                                                          |
| Chrome evidence / observed result / error | Initial rulesets `[]`, dynamic `[]`, idle web requests `0`; Global ON enabled `["ads","trackers"]` + 4 safety dynamic rules; Global OFF cleared rulesets `[]` and dynamic `0`. Evidence: `Chrome/P4-01-enabled.png`, `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Initial rulesets `[]`, dynamic `[]`, idle web requests `0`; Global ON enabled `["ads","trackers"]` + 4 safety dynamic rules; Global OFF cleared rulesets `[]` and dynamic `0`. Evidence: `Edge/P4-01-enabled.png`, `Reports/edge-automated-results.json`.     |
| Defect reference                          | `450f11f`: DNR moved to required MV3 permissions; decline-DNR-prompt N/A.                                                                                                                                                                                     |

### P4-02. Static starters and tracker switch

**Preconditions:** Global/network ON; Rules & bundled sets expanded.

**Exact actions:** Uncheck Advertising starter, Save, inspect enabled rule IDs. Re-enable; turn Tracker protection OFF/ON and save; independently toggle Analytics / tracking starter.

**Expected:** ads and trackers are enabled only under their respective switches. Bundles contain 12 and 11 network rules. This confirms installed sets, not real-world coverage; no full EasyList claim.

| Result field                              | Record                                                                                                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                 |
| Edge result                               | PASS                                                                                                                                                                                                                                                 |
| Chrome evidence / observed result / error | Rulesets toggled cleanly: no-Ads `["trackers"]`, no-Tracker-switch `["ads"]`, no-Analytics `["ads"]`, both ON `["ads","trackers"]`; `dist/rules/ads.json` = 12 rules, `trackers.json` = 11 rules. Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Rulesets toggled cleanly: no-Ads `["trackers"]`, no-Tracker-switch `["ads"]`, no-Analytics `["ads"]`, both ON `["ads","trackers"]`; `dist/rules/ads.json` = 12 rules, `trackers.json` = 11 rules. Evidence: `Reports/edge-automated-results.json`.   |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                 |

### P4-03. Dynamic pixel blocking and block counters

**Preconditions:** B active. Global/network ON. Rules & bundled sets open.

**Exact actions:** Enter ||127.0.0.1/tests/fixtures/pixel.svg*$image as Custom rules, Validate & diagnose, Save. On B click Request tracking-pixel fixture. Invoke real toolbar → Inspect blocked matches, then dashboard → Refresh diagnostics.

**Expected:** Pixel fails while matching rule is on; with network OFF it loads. Snapshot contains actual block rule IDs/timestamps, not URLs or a lifetime count; API failure is visible. Native badge is browser action count. Reload between comparisons.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                                                                                                                                                                                                                                                                                          |
| Edge result                               | NOT TESTED                                                                                                                                                                                                                                                                                                                          |
| Chrome evidence / observed result / error | Partial: Validate & diagnose (`1 network and 0 cosmetic rules parsed`), pixel blocked when Network ON (`Pixel blocked or unavailable...`), and loaded when Network OFF (`Pixel loaded.`) PASSED (`Chrome/P4-03-pixel-blocked.png`). Toolbar `Inspect blocked matches` requires user toolbar `activeTab` click and stays NOT TESTED. |
| Edge evidence / observed result / error   | Partial: Validate & diagnose (`1 network and 0 cosmetic rules parsed`), pixel blocked when Network ON (`Pixel blocked or unavailable...`), and loaded when Network OFF (`Pixel loaded.`) PASSED (`Edge/P4-03-pixel-blocked.png`). Toolbar `Inspect blocked matches` requires user toolbar `activeTab` click and stays NOT TESTED.   |
| Defect reference                          | Port-matching fix (`7527b42`): `                                                                                                                                                                                                                                                                                                    |     | host/path`now compiles with`requestDomains: [host]`+`urlFilter: |     | host*/path`to match`:5175`/`:4180`. |

### P4-04. Allowlist, blocklist and never-touch precedence

**Preconditions:** Global/network ON; disposable loopback fixtures only.

**Exact actions:** Add 127.0.0.1 to Blocked domains and Save; try navigating to http://127.0.0.1:4180/fixture-page. Add same domain to Allowlisted domains, Save/reload. Remove allowlist, add it under Settings → Never-touch domains, save/reload. Remove all test exceptions after.

**Expected:** Blocklist can block navigation; allowlist/never-touch override it, with conflict diagnosis. Page tools/cosmetics refuse never-touch. Previously blocked requests need reload; do not test on a live payment flow.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                                                                                                   |
| Edge result                               | PASS                                                                                                                                                                                                                                                                                                                                   |
| Chrome evidence / observed result / error | Blocklist blocked `http://127.0.0.1:4180/fixture-page` navigation (`blockedNav=true`); Allowlist allowed load (`allowLoaded=true`); Never-touch showed conflict diagnosis (`allowlist/never-touch overrides blocklist`) and allowed load (`neverLoaded=true`); exceptions restored. Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Blocklist blocked `http://127.0.0.1:4180/fixture-page` navigation (`blockedNav=true`); Allowlist allowed load (`allowLoaded=true`); Never-touch showed conflict diagnosis (`allowlist/never-touch overrides blocklist`) and allowed load (`neverLoaded=true`); exceptions restored. Evidence: `Reports/edge-automated-results.json`.   |
| Defect reference                          | Blocklist navigation fix (`803ff29`): `compile.ts` now sets explicit `resourceTypes` including `main_frame` on blocklist rules (previously omitted `resourceTypes` excluded `main_frame` in Chrome/Edge DNR).                                                                                                                          |

### P4-05. Feature-specific per-site exceptions

**Preconditions:** Pixel rule active, B cosmetic host granted, popup permission/host set as specified below.

**Exact actions:** In Sites, exceptions & troubleshooting enter 127.0.0.1, choose Network only exception, Allow this site / feature, Save/reload. Repeat for Cosmetics only and Popups only, removing prior exception between cases.

**Expected:** Only chosen feature receives exception. Per-site All protection disables all three. Other features retain their settings; exceptions reveal native popup policy rather than forcing Allow.

**Execution details:** Set up popup protection now (not later): add 127.0.0.1 to Popup protected sites, enable Popup protection, Save and approve contentSettings. Keep pixel rule plus cosmetics enabled. Test Network only, Cosmetics only, Popups only, then All protection; remove each exception and Save before testing the next.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-06. Permission-limited cosmetics

**Preconditions:** Global ON; network may be OFF. No loopback cosmetic grant.

**Exact actions:** Add 127.0.0.1 to Cosmetic sites, Save, decline host prompt; inspect B. Repeat approving, reload B. In a fresh profile repeat with Network blocking OFF.

**Expected:** Decline causes no injection/hiding. Approval hides #ad-banner while main article/form remain visible. Cosmetic-only protection requires selected host access, not DNR permission. Broad all-sites access is requested only when its explicit checkbox is selected.

**Execution details:** Prior download access to http://127.0.0.1/* covers the 5175 fixture too. Use a fresh disposable profile for prompt denial and a second cosmetic-only fresh profile for the no-DNR substep. Record requested schemes/subdomains rather than assuming a single-port grant.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-07. Late DOM, SPA and clean undo

**Preconditions:** B granted; cosmetics ON; no custom pixel-related exception needed.

**Exact actions:** Click Insert late ad, then Change SPA route. Invoke toolbar Undo page hiding; insert another late ad. Reload, navigate away/back and repeat Undo. Disable cosmetics and save.

**Expected:** Late ads hide; route change reauthorizes/reapplies once. Undo restores styles and stops automatic hiding until reload/settings refresh/SPA. No duplicate controller/panel; disable restores existing styles. Remove a hidden fixture node and inspect diagnostics: hidden count drops without needing another insertion. Real back/forward caching is observed separately from simulated lifecycle tests.

**Execution details:** For detached cleanup, after reloading B run `document.querySelector("#ad-banner").remove()` in B console; wait 300 ms and request Page diagnostics. Inspect hidden count before/after. For back/forward, record whether the page was actually restored from BFCache; simple reload/navigation is not proof of cached-page recovery.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-08. Forms, editable roots and recycled ads — audit regression

**Preconditions:** B granted, ad banner hidden by cosmetics.

**Exact actions:** In B DevTools append a form/input into #ad-banner: const f=document.createElement("form"); f.append(document.createElement("input")); document.querySelector("#ad-banner").append(f). Add divs with class advertisement and contenteditable="" or role="main". Wait 300 ms.

**Expected:** Container becomes visible when form arrives; editable and role-main roots stay visible. Form values are not read. This conservative guard is not proof every site login/payment control is recognized.

**Execution details:** Use B's console (not the worker):

```javascript
const f = document.createElement('form');
f.append(document.createElement('input'));
document.querySelector('#ad-banner').append(f);
for (const [name, value] of [
  ['contenteditable', ''],
  ['role', 'main'],
]) {
  const el = document.createElement('div');
  el.className = 'advertisement';
  el.textContent = 'Protected fixture';
  el.setAttribute(name, value);
  document.body.append(el);
}
```

Inspect visibility after 300 ms without reading any input value. Reload B to reset.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-09. Data attributes and site-owned styles — audit regression

**Preconditions:** B granted. Custom rule 127.0.0.1##[data-ad-slot] saved.

**Exact actions:** In B console create a div with id audit-dynamic and text Fixture; append it, wait 300 ms; set data-ad-slot=fixture, wait for hide. Then set its style.display="grid" and remove data-ad-slot. Invoke Undo.

**Expected:** Data attribute change triggers hiding; after removal it becomes visible with site-owned display:grid preserved. No PageForge overwrite of a newer site style.

**Execution details:** In B console run `const el=document.createElement('div'); el.id='audit-dynamic'; el.textContent='Fixture'; document.body.append(el);`. Wait 300 ms, run `el.setAttribute('data-ad-slot','fixture')`, observe hide, then `el.style.display='grid'; el.removeAttribute('data-ad-slot');`. Wait 300 ms; Undo; inspect `getComputedStyle(el).display`.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-10. Promotional and cookie overlays

**Preconditions:** B granted; Promotional overlays and Cookie-consent overlays initially OFF.

**Exact actions:** Enable Promotional overlays/Save/reload; click Lock scroll for overlay test. Inspect overflow then Undo page hiding. Separately add a div class cookie-consent-overlay and fixed positioning with text Fixture; enable Cookie-consent overlays and reload/recreate it.

**Expected:** Fixed promotional overlay hides and locked scrolling restores where safe; Undo restores owned prior styles. Cookie overlay hides only when explicitly enabled; no Accept/Reject click or consent value changes. Protected/live-dialog guards can intentionally leave overlays visible.

**Execution details:** With Consent OFF, add in B console `const c=document.createElement('div'); c.className='cookie-consent-overlay'; c.textContent='Fixture'; c.style.cssText='position:fixed;inset:20px;background:white'; document.body.append(c);`. Confirm visible. Enable Cookie-consent overlays/Save, reload and repeat that creation; confirm hidden, then Undo. Reload before the promotional scroll test to avoid one overlay obscuring another.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-11. Zapper hover, once and Escape

**Preconditions:** B granted, cosmetics ON; sponsored cards visible (remove any prior sponsored rule).

**Exact actions:** Toolbar → Element Zapper; close toolbar, hover first sponsored card, click; observe match count. Click Hide once, Undo, then Escape.

**Expected:** Clear highlight; count reflects selector. Hide once affects selected card only and creates no durable rule. Undo restores it; Escape removes controls/listeners without changing page form values.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-12. Zapper permanent, similar and durable undo

**Preconditions:** Same fixture, no sponsored rule.

**Exact actions:** Select sponsored card; Hide permanently must initially be disabled. Click Block similar elements, inspect 2 matches, Preview hide, Hide permanently. Immediately click Undo and reload; repeat save and reload without undo, then remove the exact saved line in Custom rules.

**Expected:** Preview shows both cards; save adds hostname-scoped selector; immediate Undo removes saved rule and restores page. Saved rule survives reload until removed. Broad/no stable/form/root selections refuse permanent save or hiding as described.

**Execution details:** After preview and save, record the generated hostname-scoped rule from dashboard Custom rules. Immediately Undo, verify the exact line is gone and reload B; repeat save without Undo and verify it persists. Reopen Zapper to select the form/root: hiding must be refused, not merely disabled visually.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-13. Paste, rejected syntax, staging and list search

**Preconditions:** Filter list manager open, no list enabled from this test.

**Exact actions:** Paste contents of tests/fixtures/blocker-list.txt; Validate list. Name Audit fixture, choose custom, Stage supported rules (skip rejected lines); inspect B BEFORE saving, then Save. Search Audit; toggle list off/on and save; Review/update, change text and restage; remove and save.

**Expected:** 3 network + 1 cosmetic supported, 2 rejected lines with reasons. Staging alone changes no installed rules. Save activates only accepted subset; version/hash changes on restaging; search/toggle/remove work. No remote code or scriptlets accepted.

| Result field                              | Record                                                                                                                                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                 |
| Edge result                               | PASS                                                                                                                                                                                                                                                 |
| Chrome evidence / observed result / error | Validated `3 network · 1 cosmetic · 2 rejected · 2 comments/duplicates`; pixel loaded before Save, blocked after Save; search `Audit`, toggle off/on, Review/update (`v2`), and removal verified. Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Validated `3 network · 1 cosmetic · 2 rejected · 2 comments/duplicates`; pixel loaded before Save, blocked after Save; search `Audit`, toggle off/on, Review/update (`v2`), and removal verified. Evidence: `Reports/edge-automated-results.json`.   |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                 |

### P4-14. Explicit URL fetch and failure paths

**Preconditions:** Loopback user-selected list source; no fetch until click.

**Exact actions:** Enter http://127.0.0.1:5175/tests/fixtures/blocker-list.txt; click Fetch selected list for review, decline then approve host grant in fresh profile. Try http://127.0.0.1:4180/redirect and /downloads/login.zip and /oversized-list. Try a URL containing ?token=fixture.

**Expected:** Fetch is explicit, credential/referrer-free and capped at 2 MiB; redirect/HTML/oversize/query input fails visibly. Merely enabling or reopening a stored list makes no fetch. Supported/rejected preview precedes Stage/Save.

**Execution details:** Grant denial needs a fresh profile without any loopback access. Use full URLs for failure probes: `http://127.0.0.1:4180/redirect`, `http://127.0.0.1:4180/downloads/login.zip`, `http://127.0.0.1:4180/oversized-list`. Request each explicitly; inspect its visible error. Confirm no new list request just from reopening Blocker.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-15. Invalid custom rules, quotas and rollback

**Preconditions:** Known working pixel rule; export it first.

**Exact actions:** Try ##body and ||ads.example^$redirect=noop.js in Custom rules; Save. Then paste 5,001 unique rules generated by Array.from({length:5001},(_,i)=>"||q"+i+".example^").join("\n") into a list, Validate/Stage/Save. Separately use 201 unique cosmetic rules ##.fixture-N.

**Expected:** Custom invalid rules refuse save. Dynamic total >5,000 or enabled cosmetic >200 fails without truncating/replacing working protection; visible error. The public UI cannot force shared native quota exhaustion; mocked rollback tests cover it, real API failure remains unverified unless observed.

**Execution details:** Generate the two paste strings in extension-page DevTools using `copy(Array.from({length:5001},(_,i)=>"||q"+i+".example^").join("\n"))` and `copy(Array.from({length:201},(_,i)=>"##.fixture-"+i).join("\n"))`. Paste into separate staged lists, removing the rejected pending list before the next attempt. Re-request the working pixel after each rejection and compare installed rule counts. Shared native quota exhaustion remains NOT TESTED unless an actual API error occurs; application cap rejection is a different substep.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                                                                                                                                              |
| Edge result                               | PASS                                                                                                                                                                                                                                                                                                                                                                              |
| Chrome evidence / observed result / error | `##body` and `$redirect=noop.js` rejected; 5,001 network list rejected (`Dynamic quota exceeded: 5006/5000`); 201 cosmetic list rejected (`Cosmetic rule quota: at most 200`); dynamic count stayed `5->5` and working pixel stayed blocked. (Shared native Chrome quota exhaustion remains covered by mocked rollback tests.) Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | `##body` and `$redirect=noop.js` rejected; 5,001 network list rejected (`Dynamic quota exceeded: 5006/5000`); 201 cosmetic list rejected (`Cosmetic rule quota: at most 200`); dynamic count stayed `5->5` and working pixel stayed blocked. (Shared native Edge quota exhaustion remains covered by mocked rollback tests.) Evidence: `Reports/edge-automated-results.json`.     |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                                                                                                                                              |

### P4-16. Config import/export and malformed data

**Preconditions:** Export current configuration through dashboard to JSON.

**Exact actions:** Reset blocker; import exported file, inspect switches before Save. Try a copy with version:99, a nonboolean enabled, duplicate list IDs, and a file >20 MiB (generated locally). Restore original file, enable deliberately and save.

**Expected:** Reset affects only blocker; host grants/downloads remain. Import stages OFF, makes no fetch/grant and applies only on Save. Malformed/oversize import rejects with error; accepted export preserves rules/list metadata, not request activity.

**Execution details:** Export after staging/saving at least one fixture list so duplicate-ID validation can be tested. Make separate local copies of the JSON for each malformed field; do not edit the valid original. Set root version to 99; separately root enabled to "yes"; separately duplicate one entry in lists with the same id. For an oversized file in PowerShell use `[IO.File]::WriteAllText((Join-Path $Run "oversized-config.json"), (" " * (20MB + 1)))`. Import each separately, record the rejection, then restore the valid export. Observe installed pixel behavior before Save to confirm staging did not apply changes.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | PASS                                                                                                                                                                                                                                                                                                                                                                                     |
| Edge result                               | PASS                                                                                                                                                                                                                                                                                                                                                                                     |
| Chrome evidence / observed result / error | Reset turned protection OFF; import staged OFF and pixel loaded before Save; `version: 99`, `enabled: "yes"`, duplicate list IDs, and `>20 MiB` files rejected cleanly (`Unsupported blocker configuration.`, `Invalid protection switch.`, `Duplicate list ID...`, `Import exceeds 20 MiB.`); valid restore + Save re-blocked pixel. Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | Reset turned protection OFF; import staged OFF and pixel loaded before Save; `version: 99`, `enabled: "yes"`, duplicate list IDs, and `>20 MiB` files rejected cleanly (`Unsupported blocker configuration.`, `Invalid protection switch.`, `Duplicate list ID...`, `Import exceeds 20 MiB.`); valid restore + Save re-blocked pixel. Evidence: `Reports/edge-automated-results.json`.   |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                                                                                                                                                     |

### P4-17. Native popup policy and revocation — audit regression

**Preconditions:** B active; Popup protected sites contains 127.0.0.1; popup switch initially OFF.

**Exact actions:** Enable popup protection, Save/approve contentSettings. On B click Open test popup. In worker console read await chrome.contentSettings.popups.get({primaryUrl:"http://127.0.0.1:5175"}). Add popup exception and repeat. Remove contentSettings via browser permission controls or extension worker console await chrome.permissions.remove({permissions:["contentSettings"]}).

**Expected:** Setting reports block while enabled. User-gesture popup behavior may vary; record actual opening separately. Exception restores browser policy. Revocation turns popup feature off while DNR/cosmetic restoration still works; never-touch sites get no override. No window.open patching.

**Execution details:** For FB-01 start a host-authorized 64 MiB slow manual fixture at 128 KiB/s before removing contentSettings. Keep other policies unchanged. Observe bytes continue/queue remains running while popup protection becomes OFF; DNR and cosmetics still apply. Native policy must read block before removal. A user-gesture popup opening is recorded separately and is not by itself evidence the native setting failed.

| Result field                              | Record                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                             |
| Edge result                               | NOT TESTED                                                             |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames.         |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames.         |
| Defect reference                          | FB-01; regression covered automatically, browser confirmation pending. |

### P4-18. Temporary pause, expiry and restart

**Preconditions:** Pixel rule/cosmetics active for B; all persistent exceptions removed.

**Exact actions:** Enter 127.0.0.1 → Troubleshoot: pause 5 minutes; approve alarms. Reload B, test pixel/cosmetics. Leave browser running five minutes, reload; repeat with Resume now. Repeat pause then full browser restart.

**Expected:** Network/cosmetics/native popup override pause together. Expiry/Resume now restores protection; session pause does not persist indefinitely after restart. Device sleep can delay alarms. No automatic filter-list download.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-19. Host/DNR revocation and never-touch updates

**Preconditions:** B cosmetic grant active and hidden ads; network protection ON.

**Exact actions:** Revoke loopback site access, then reopen toolbar/refresh settings; reload B. Regrant intentionally. Add 127.0.0.1 to never-touch while B is open; Save. Separately revoke declarativeNetRequest using worker console chrome.permissions.remove({permissions:["declarativeNetRequest"]}).

**Expected:** Existing page hiding restores and later injection is denied after host removal/never-touch refresh. DNR revocation disables network protection without requesting it again or disabling otherwise-authorized cosmetics. Re-enable only through explicit Save prompt.

**Execution details:** Before checking host removal, regrant loopback, remove its never-touch entry and re-enable cosmetics. Note: per `450f11f`, `declarativeNetRequest` is a required MV3 manifest permission and cannot be removed via `chrome.permissions.remove`; focus real-browser verification on loopback host removal, never-touch updates, and slow download preservation (FB-01 continues to be verified on `contentSettings`, `contextMenus`, and `downloads.open` in P3-24/P4-17).

| Result field                              | Record                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                             |
| Edge result                               | NOT TESTED                                                             |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames.         |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames.         |
| Defect reference                          | FB-01; regression covered automatically, browser confirmation pending. |

### P4-20. Worker wake, reload and browser restart

**Preconditions:** Persist pixel rule, list toggles, site exception and cosmetics. No temporary pause.

**Exact actions:** Close service-worker inspector and wait >=45 seconds; invoke toolbar, request pixel. Reload extension, reload B; fully exit/restart browser and repeat. Inspect static/dynamic/session rules and registered scripts via worker console.

**Expected:** Persisted rule classes and authorized scripts reconcile after wake/reload; temporary session rules clear or expire. No duplicate observers, lists/refetches or loss of download settings. A brief under-blocking window during cross-class reconciliation is documented, not claimed impossible.

**Execution details:** Read enabled/static, dynamic, session rules and registered scripts with the guide's exact diagnostic commands before and after each lifecycle step. Record which sleep/reload/restart substep actually occurred. Close the inspector again after collecting results.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                                                                                                                                                                                                                                                                                                                                            |
| Edge result                               | NOT TESTED                                                                                                                                                                                                                                                                                                                                                                            |
| Chrome evidence / observed result / error | Partial: Persisted IndexedDB->DNR reconciliation on browser relaunch + `Extensions.loadUnpacked` PASSED (`ads`/`trackers` rulesets, 5 dynamic rules, 0 session rules, pixel blocked; `Chrome/P4-20-after-restart.png`). Persistent `chrome://extensions` Load unpacked restart, extension-card Reload, and >=45s idle worker sleep (blocked by CDP debugger session) stay NOT TESTED. |
| Edge evidence / observed result / error   | Partial: Persisted IndexedDB->DNR reconciliation on browser relaunch + `Extensions.loadUnpacked` PASSED (`ads`/`trackers` rulesets, 5 dynamic rules, 0 session rules, pixel blocked; `Edge/P4-20-after-restart.png`). Persistent `edge://extensions` Load unpacked restart, extension-card Reload, and >=45s idle worker sleep (blocked by CDP debugger session) stay NOT TESTED.     |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                                                                                                                                                  |

### P4-21. Long page and observer work limits

**Preconditions:** B granted; remove permanent zapper rules; Custom rule 127.0.0.1##.ordinary-row.

**Exact actions:** In B console append 20,000 divs of class ordinary-row using a DocumentFragment. Use toolbar Page diagnostics, then Undo. Insert a burst of 500 elements afterward.

**Expected:** Broad >100-match subtree is guarded; page remains usable; diagnostics report guard/work-cap rather than invented success. Undo disconnects cosmetics. Native selector queries are not a hard 16 ms CPU guarantee; record any freeze/heap growth.

**Execution details:** In B console run:

```javascript
const fragment = document.createDocumentFragment();
for (let n = 0; n < 20000; n++) {
  const row = document.createElement('div');
  row.className = 'ordinary-row';
  row.textContent = 'Fixture ' + n;
  fragment.append(row);
}
document.body.append(fragment);
```

Read Page diagnostics, Undo, then create another fragment with 500 rows using the same loop with n<500. Record responsiveness and diagnostic counters; reload to release this test DOM. Do not infer a total-memory bound from counters.

| Result field                              | Record                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                     |
| Edge result                               | NOT TESTED                                                     |
| Chrome evidence / observed result / error | None; enter substep outcomes and sanitized evidence filenames. |
| Edge evidence / observed result / error   | None; enter substep outcomes and sanitized evidence filenames. |
| Defect reference                          | None newly assigned; enter a reference if this case fails.     |

### P4-22. Privacy, coexistence and UI regression

**Preconditions:** Clean profile or recorded config; Phase 3 fixture downloads available.

**Exact actions:** Open all extension pages idle and inspect Network. Export config and inspect session snapshot after toolbar matches. Use keyboard navigation, dark/light theme, 390px narrow window and 200% zoom. Repeat P3-09, P3-16, P3-17 and P3-24 with protection enabled.

**Expected:** No telemetry/remote JS/automatic list traffic; snapshots have IDs/timestamps only, exports no history. UI labels and focus usable; no horizontal overflow. Download originals preserved, 500 MiB/export works and own-origin engine requests remain exempt.

**Execution details:** Record subresults for the repeated P3 safety/download cases; earlier results with protection OFF do not cover coexistence. No real website filtering effectiveness is claimed by these fixture results.

| Result field                              | Record                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome result                             | NOT TESTED                                                                                                                                                                                                                                                                                                                 |
| Edge result                               | NOT TESTED                                                                                                                                                                                                                                                                                                                 |
| Chrome evidence / observed result / error | Partial: All 4 extension pages idle `0` requests, export JSON free of URL/history, light/dark themes, 390px and 640px (200% zoom equivalent) zero horizontal overflow PASSED (`Chrome/P4-22-dark-390.png`). Coexistence P3-09/16/17/24 (and post-button Tab focus observation) stay NOT TESTED pending interactive grants. |
| Edge evidence / observed result / error   | Partial: All 4 extension pages idle `0` requests, export JSON free of URL/history, light/dark themes, 390px and 640px (200% zoom equivalent) zero horizontal overflow PASSED (`Edge/P4-22-dark-390.png`). Coexistence P3-09/16/17/24 (and post-button Tab focus observation) stay NOT TESTED pending interactive grants.   |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                                                                                       |

### P4-23. Party, resource and domain constraints

**Preconditions:** Global/network ON; no allowlist/never-touch/site exception for loopback. No other pixel-blocking list/rule enabled.

**Exact actions:** Save custom `||127.0.0.1/tests/fixtures/pixel.svg*$image,third-party`. On B click Request tracking-pixel fixture. Open `http://localhost:5175/tests/fixtures/blocker-manual.html`; in its DevTools console run `const i = new Image(); i.src = 'http://127.0.0.1:5175/tests/fixtures/pixel.svg'; document.body.append(i);` and inspect Network. Change the rule to `||127.0.0.1/tests/fixtures/pixel.svg*$image,domain=127.0.0.1`, reload both pages and repeat. Finally use `$script` instead of `$image` and repeat the image requests.

**Expected:** Third-party rule permits the same-site B request and blocks the localhost-initiated cross-site image. Domain-constrained rule blocks only the 127.0.0.1-initiated request. Script-only rule does not block image requests. These are local DNR behavior checks, not third-party site effectiveness evidence.

| Result field                              | Record                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chrome result                             | PASS                                                                                                                                                                                                                                                         |
| Edge result                               | PASS                                                                                                                                                                                                                                                         |
| Chrome evidence / observed result / error | `third-party` allowed `127.0.0.1` (`true`) & blocked `localhost` cross-site (`false`); `domain=127.0.0.1` blocked `127.0.0.1` (`false`) & allowed `localhost` (`true`); `$script` allowed image (`true`). Evidence: `Reports/chrome-automated-results.json`. |
| Edge evidence / observed result / error   | `third-party` allowed `127.0.0.1` (`true`) & blocked `localhost` cross-site (`false`); `domain=127.0.0.1` blocked `127.0.0.1` (`false`) & allowed `localhost` (`true`); `$script` allowed image (`true`). Evidence: `Reports/edge-automated-results.json`.   |
| Defect reference                          | None newly assigned.                                                                                                                                                                                                                                         |
