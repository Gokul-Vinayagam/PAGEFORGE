# Phase 3 & 4 final acceptance preparation — verification record

Completed **2026-12-11 (Asia/Kolkata)**. Baseline branch **main**, clean at
**c29ced3** (`fix: harden Phase 3 and 4 acceptance boundaries`). Package and manifest
remain **0.4.0**, Manifest V3, minimum Chrome 120. No remote was configured or changed;
no push/publication occurred. The delivery commit follows c29ced3; obtain its exact
ID with `git log -1 --oneline` in the delivered source archive.

**Phase 3: PENDING. Phase 4: PENDING. Phase 5: NOT AUTHORIZED.**
User-reported Phase 1/2 acceptance is preserved. Personal Chrome/Edge acceptance
has not been performed by this agent. No manual case is marked PASS.

## Actual automated results

The final sequence ran on Linux with **Node 24.24.0**, npm 11.21.3,
Playwright 1.65.2. Each script completed before the next began. Fixture servers
were owned by the relevant suite; no conflicting manual servers ran alongside them.
The initial Dec 10 baseline used Node 24.22.3; after workspace restart the entire
requested sequence was rerun on Dec 11. All logs below are from that fresh sequence
unless explicitly labeled baseline/reproduction.

| Actual command                         | Result              | Evidence and scope                                                                                                                                    |
| -------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                               | PASS, exit 0        | [Log](results/final-browser-20261211/logs/npm-ci.log); pinned dependencies unchanged                                                                  |
| `npm run check`                        | PASS, exit 0        | [Log](results/final-browser-20261211/logs/check.log); lint, formatting, 152 tests / 23 files, strict typecheck and build                              |
| `npm run test:engine-browser`          | PASS, exit 0        | [Log](results/final-browser-20261211/logs/engine-browser.log); 15 tests: 5 download/worker cases plus 10 blocker DOM cases                            |
| `npm run test:memory`                  | PASS, exit 0        | [Log](results/final-browser-20261211/logs/memory.log); generated 500 MiB, incremental hash and Node RSS budget                                        |
| `npm run test:preview`                 | PASS, exit 0        | [Log](results/final-browser-20261211/logs/preview.log); 5 UI tests, extension APIs disabled in preview                                                |
| `npm run test:e2e -- --max-failures=1` | **BLOCKED**, exit 1 | [Log](results/final-browser-20261211/logs/extension-e2e.log); first browser launch failed, 12 tests did not run, **zero extension assertions passed** |
| `npm run package`                      | PASS, exit 0        | [Log](results/final-browser-20261211/logs/package.log); rebuilt extension ZIP, no permission changes                                                  |

Exact browser selection for the Linux runs:

```sh
PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:engine-browser
PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:preview
PAGEFORGE_CHROMIUM_PATH=/workspace/scratch/da30286ea79c/browser-tools/full-chromium/usr/lib/chromium/chromium npm run test:e2e -- --max-failures=1
```

`/tmp/chromium` is lightweight Chromium **158.0.8127.0**, used only for worker/DOM/UI
fixtures. E2E used full extension-capable Chromium **156.0.8078.129**, not
chrome-headless-shell. The runtime log is explicit about the executable and failure.
No installed Edge or Google Chrome executable was found in PATH/browser tools.
The user's normal browser installations/profiles were never accessed.

The extra Dec 10 `npm run fixtures:range` smoke check started the actual fixture,
received `/health` = ready and a one-byte **206** response with
`Content-Range: bytes 0-0/1024`, then stopped only that fixture process.
[Result](results/final-browser-20261211/fixture-smoke.json).
Windows PowerShell instructions are prepared but **NOT TESTED on Windows here**.

## Full-browser blocker investigation

The Dec 10 and fresh Dec 11 full-Chromium attempts both fail with:

```text
FATAL:chrome/browser/process_singleton_posix.cc:297
Check failed: . socket() failed: Operation not permitted (1)
```

A separate Python `socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)` probe also
returned `[Errno 1] Operation not permitted` in both workspace sessions. This
establishes an environment-level Unix-domain socket restriction; the failing
Chromium call is its profile-singleton socket setup. It does not establish that
PageForge's extension APIs work or fail. No sandbox/security restriction was bypassed,
no assertions were removed, and lightweight Chromium was not substituted into E2E.
`--max-failures=1` stops repeated launch attempts after the same prerequisite fails;
it does not skip assertions in the test source.

**Unverified here:** real extension DNR/contentSettings enforcement, permission
prompts, offscreen messaging under the extension lifecycle, native downloads and
cancellation, alarms, extension service-worker restart, OS folder/file dialogs, and
Chrome/Edge-specific behavior. Existing mocked API tests and real worker/OPFS tests
cover narrower boundaries only. Even a future E2E pass uses a disposable test copy
with fixture/API grants and cannot replace manual permission acceptance.

## Confirmed defect and regression evidence

**FB-01: unrelated permission removal stopped downloads.** The service-worker entry
point responded to every `chrome.permissions.onRemoved` event by initializing and
pausing the entire queue and active engine. Revoking `contentSettings`,
`declarativeNetRequest`, `contextMenus` or `downloads.open` therefore interrupted
host-authorized downloads unrelated to the removed feature.

The fix is a narrow event guard in `src/background/index.ts`. Those API-only
removals no longer change transfer/queue state. Removing any host grant, `downloads`,
`webRequest` or `alarms` still conservatively pauses queue/engine work: these affect
fetch authorization, handoff monitoring or scheduled stopping. Blocker-specific
reconciliation is unchanged and still turns off only unavailable protection.
Host removal may pause unrelated-host jobs as the existing conservative policy;
this patch does not introduce per-job revocation routing.

[Eight regression cases](../tests/integration/permission-removal.test.ts) exercise
four unrelated API removals, combined host/API removal and retained stopping for
three transfer/scheduler permissions. They execute the actual entry-point listener
with mocked Chrome/dependency ports. Against the original source, the four unrelated
cases failed and the four safety cases passed; with the fix all eight pass as part
of the final check. [Original-source failure](results/final-browser-20261211/logs/confirmed-permission-regression.log).
Real-browser confirmation is explicitly included in P3-24, P4-17 and P4-19.

During development, an initial new-test type annotation and non-null assertions
failed TypeScript/lint before assertions; these were corrected before the final
sequence. Initial exploratory tests also considered transfer/scheduler permission
removal; review retained the existing safety stop for those cases. The final
regression set was rerun against the original implementation to verify the specific
four failures. No pre-existing tests or acceptance assertions were weakened.

## Memory and integrity measurements

Both fresh 500 MiB tests produced SHA-256
`2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5`
and maximum observed network chunks of **65,536 bytes**.

| Measurement                      | Actual                             | Limit / interpretation                      |
| -------------------------------- | ---------------------------------- | ------------------------------------------- |
| Browser worker transfer          | 11.765 seconds                     | Local fixture; no speed-gain claim          |
| Worker heap + ArrayBuffer growth | 12,752,990 bytes (about 12.16 MiB) | Below 64 MiB budget, sampled via CDP        |
| Total browser RSS                | **Unavailable / null**             | Not measured, not zero, not claimed bounded |
| Node transfer                    | 4.884 seconds                      | Includes local server and incremental hash  |
| Node RSS growth                  | 65,089,536 bytes (about 62.07 MiB) | Below 192 MiB budget                        |

[Browser measurement](results/final-browser-20261211/memory-browser.json) ·
[Node measurement](results/final-browser-20261211/memory-node.json).

## Review boundaries and repository integrity

Inspected the current manifest, queue authorization and scheduling, handoff gating,
permission listeners, blocker restoration, rule installation rollback, selector and
zapper behavior, fixture controls, existing automated tests and the previous audit.
The prior completion/flush/checkpoint and cosmetic-protection fixes remain intact.
No additional confirmed runtime defect was found in this focused continuation;
this is not a claim of exhaustive security or real-site correctness.

- Original browser transfers still run until a complete validated candidate is
  durably staged; candidate errors/uncertain eligibility preserve the original.
  No early-cancel logic, original pause or history deletion was introduced.
- No private URL/credential storage, replay or cookie policy was changed. Browser
  managed session cookies remain subject to browser policy; signed/query URLs
  remain outside automatic interception.
- No message authorization, permission prompt, DNR precedence/quota, import schema,
  offscreen ownership, OPFS checkpoint, protected-element guard or observer budget
  was relaxed. No new permission, network activity or telemetry was added.
- Runtime source outside the one permission listener is unchanged. Historical test
  logs/reports and Git history remain; current results use a new directory.
- Automated commands ran in an isolated source snapshot to preserve the original
  repository's historical generated artifacts. The fresh tested dist is delivered;
  the previous root dist was retained outside the repository before replacement.

## Acceptance procedure corrections

The [new tracker](FINAL-BROWSER-ACCEPTANCE.md) contains **P3-01–P3-24 and
P4-01–P4-23** with preconditions, exact actions, expected results, separate Chrome
and Edge status, evidence/error fields and defect references. All **94** manual
result fields remain NOT TESTED.

The [Windows guide](WINDOWS-ACCEPTANCE.md) supplies exact PowerShell commands,
full Chromium selection for automation, sequential server use, installed-browser
path discovery, disposable profiles, version recording and safe evidence collection.
It corrects ambiguous earlier instructions without weakening their expectations:

- Reset does not revoke permissions; download and cosmetic host grants overlap
  across ports. Prompt tests require genuinely ungranted/fresh profiles.
- Profile-specific restarts/crashes are separate from extension reload; only a
  verified disposable PID may be stopped. No process-name-wide termination.
- Browser-wins fallback is safe but does not prove successful handoff. Required
  takeover/interruption substeps stay untested if timing never exercises them.
- The domain field is an inclusion filter; `(` is a syntax test, not a hostile
  backtracking benchmark. Generated media bytes are not valid playable video.
- A user-gesture popup can differ from native popup-setting evidence. Application
  quota rejection differs from real shared Chrome quota exhaustion.
- Partial steps, absent native permissions, unobserved worker sleep/BFCache and
  unsupported OS behavior are recorded honestly instead of inferred as PASS.

## Changed files and remaining user actions

Runtime: `src/background/index.ts`.
Regression: `tests/integration/permission-removal.test.ts`.
New procedures: `docs/FINAL-BROWSER-ACCEPTANCE.md`, `docs/WINDOWS-ACCEPTANCE.md`,
this report. Updated links/status: `README.md`, `PLAN.md`, `docs/ACCEPTANCE-AUDIT.md`,
`docs/PHASE-3.md`, `docs/PHASE-4.md`. Fresh evidence:
`docs/results/final-browser-20261211/`. No dependencies or manifest changes.

1. Extract the delivered source into a new folder; run the Windows guide's Node 24
   commands sequentially. Run full extension E2E locally and retain its actual result.
2. Load the rebuilt dist into separate disposable installed Chrome and Edge profiles.
3. Execute all 47 cases in each browser, recording version, exact substep outcome
   and sanitized evidence. Permission, interception, restart, scheduler, OS export,
   DNR/cosmetic/zapper and coexistence cases remain manual work.
4. Send the filled tracker and sanitized failures. Do not send normal browser
   profiles, HAR files with credentials or private download URLs.

Both gates remain pending until the required browser checks actually pass.
Unverified native behavior, local storage quota/eviction, arbitrary website
compatibility, real-world ad coverage and dishonest server representations remain
limitations. There are no speed claims or DRM/site extraction features in this work.
