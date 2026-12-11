# PageForge v0.4.0 — Phase 3 and Phase 4 acceptance audit

Audit date: **2026-12-10 (Asia/Kolkata)**. Starting commit: **9c41992**.

**Both phases remain PENDING — USER ACTION REQUIRED.** Available local tests passed
after regression fixes. Full extension-capable Chromium startup is **BLOCKED** before
extension assertions. Edge and the user's personal browsers are **NOT TESTED**.
Phase 1/2 user acceptance remains valid; Phase 5 was not started or authorized.

## Scope and evidence

Reviewed README, PLAN, both phase reports, manifest, build/test scripts, transfer
planner/HTTP validation/checkpoints/OPFS/IDB/hash/export, queue/handoffs/replay evidence,
scheduler/permission brokers, DNR compiler/installer/parser/configuration, list fetcher,
page controller/cosmetics/zapper, React controls and local fixtures/tests. Existing
assertions were retained; no acceptance criterion or production permission was weakened.

This is a source and automated acceptance audit, not a guarantee that every website,
OS/browser policy, hostile server or storage-failure timing has been exercised. The
manual cases below are still required. Mocked chrome APIs are identified explicitly.

## Commands and actual results

Environment: Linux, Node 24.22.3, npm 11.21.3, Playwright 1.65.2. Fixture/preview
runs used lightweight Chromium 158.0.8127.0. Full extension launch used Chromium
156.0.8078.129 at the explicit executable path below. No Edge executable was found
among installed browser tools/PATH. No hosted CI or real-world ad coverage run is claimed.

| Command                                | Actual result                                                                                      | What this establishes                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `npm ci`                               | PASS                                                                                               | Pinned dependencies installed; no dependency changes             |
| `npm run check`                        | PASS: 144 tests / 22 files; lint, format, strict TypeScript, build                                 | Includes existing assertions and new regression coverage         |
| `npm run fixtures:range`               | PASS: server started, `/health` returned ready, one-byte request returned 206 and `bytes 0-0/1024` | Actual local fixture startup/response; stopped after check       |
| `npm run test:engine-browser`          | PASS: 15 tests (5 download + 10 blocker DOM)                                                       | Real worker/OPFS/IDB/DOM; not packaged extension APIs            |
| `npm run test:memory`                  | PASS: generated 500 MiB plus matching SHA-256                                                      | Separate Node process RSS budget                                 |
| `npm run test:preview`                 | PASS: 5 tests (4 existing UI + 1 blocker)                                                          | React preview and validation; extension APIs disabled in preview |
| `npm run test:e2e -- --max-failures=1` | BLOCKED: first browser launch failed; 12 tests did not run                                         | **Zero extension assertions passed**; not an acceptance pass     |
| `npm run package`                      | PASS                                                                                               | Rebuilt extension ZIP; archive/manifest checks                   |

The same command names exist in package.json. Environment-specific invocations:

```sh
PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:engine-browser
PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:preview
PAGEFORGE_CHROMIUM_PATH=/workspace/scratch/da30286ea79c/browser-tools/full-chromium/usr/lib/chromium/chromium npm run test:e2e -- --max-failures=1
```

The last command attempts a **full extension-capable browser**, not headless-shell.
Chromium fails creating its profile-singleton socket: `socket() failed: Operation not
permitted`; process exits before loading the test extension. The suite reports one
failed test initialization and 12 not run. It was attempted before and after the audit
fixes. The environment restriction was not bypassed, and tests were not skipped in code.
The fixture/preview executable is not used as evidence of real extension acceptance.

The production manifest retains optional permissions. E2E uses a disposable test copy
with loopback host/API grants, so even a future E2E pass will not prove real permission
prompts, OS dialogs, context menus or personal Chrome/Edge acceptance.

## Phase 3 results

**Automated: PASS within tested scope.** The 119 non-blocker unit/contract tests include
Phase 1 foundations, Phase 2 downloads and Phase 3 integration. Five real-browser engine
cases and four UI preview cases cover their fixture scope. The independent 500 MiB
Node memory test also passed.

| Acceptance area           | Tested evidence                                                                                              | Still needs browser/user execution                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Segments / Range          | Planner + HTTP tests: 206, ignored Range/200, empty/persistent 416, missing length, changed validators       | Actual extension request/permission path                                 |
| Pause/resume/cancel/retry | Real HTTP and worker tests; competing commands; dropped connection; speed/host caps                          | Toolbar/manager behavior across real extension/browser reload            |
| Persistence / OPFS / hash | Flush-before-commit test, abrupt worker termination, changed ETag, staging truncation, 500 MiB expected hash | Complete browser restart/crash and storage eviction in user profile      |
| Completion/handoff        | Held final commit/close and failed-commit regression; original-win/failure/refusal tests                     | Real downloads events, redirects, original completion/cancellation races |
| Queue/scheduler           | Durable queue/retry policy; new startup tests for elapsed Stop and future Start                              | Actual alarms, browser sleep/restart, optional grants                    |
| Privacy / cookies         | IDB redaction; session-only replay refusal; cookie mode and login-MIME mismatch in browser harness           | Cookie/partition policy and original browser preservation                |
| Output                    | Mocked gesture order, stream copy, duplicate name/truncation/hash refusal, 32 MiB limit/listener cleanup     | Native folder/save dialog, Open/Show, OS failures                        |
| Batch / scan / context    | Bounds/dedup/50-URL preview, link filtering and context policy                                               | Real activeTab, context-menu invocation, permissions                     |

**Browser acceptance: BLOCKED here; personal Chrome/Edge NOT TESTED.** Follow
[PHASE-3.md](PHASE-3.md#numbered-chrome-and-edge-acceptance-procedure), cases P3-01
through P3-24, on both browsers. An anonymous candidate that fails must retain the
browser original. Original cancellation is allowed only after complete candidate
validation and successful final staging flush/close/commit; matching metadata still
cannot prove a dishonest server supplied identical representations.

## Phase 4 results

**Automated: PASS within tested scope.** Twenty-five blocker unit/contract tests cover
parser/configuration/policy/compiler/quota/install rollback/list fetch/broker recovery.
Ten real DOM cases cover cosmetics, observer limits, zapper hover/once/permanent/similar/
undo, lifecycle and newly fixed protection/cleanup cases. One React preview case covers
dashboard validation, theme and narrow layout.

| Acceptance area              | Tested evidence                                                                                                           | Still needs browser/user execution                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Network / quotas             | Static generation, dynamic/session precedence, allow/block/site/tracker policies, quota rejection and rollback mocks      | Actual DNR installation/enforcement, native badge, shared quota behavior |
| Popup / pauses / worker wake | Native policy calls mocked; expiry, persisted-rule reconciliation and revocation tests                                    | Real native popup behavior, alarms, service-worker/browser restart       |
| Lists / configuration        | Supported/rejected syntax, byte/character limits, manual fetch constraints, import/export schema, forced-disabled imports | Optional host prompts and actual extension-origin fetch                  |
| Cosmetics                    | Actual DOM guards, late nodes/data attributes, reversible styles, 20,000 nodes, detached cleanup                          | Registered content scripts and live host revocation/navigation           |
| Zapper                       | Actual Shadow DOM highlight/match preview/actions/undo and stable selectors                                               | Toolbar activeTab and durable rules across packaged-extension reload     |
| Privacy                      | Sender checks, no URL fields in snapshots, no form-value reads in implementation, no scheduled list fetch                 | Full-profile request inspection and real grants                          |

**Browser acceptance: BLOCKED here; personal Chrome/Edge NOT TESTED.** Follow
[PHASE-4.md](PHASE-4.md#numbered-chrome-and-edge-acceptance-procedure), cases P4-01
through P4-23, on both browsers. Starter lists have 23 original network rules; neither
full EasyList/EasyPrivacy compatibility nor real-world blocking effectiveness was tested.

## Issues found and fixed

1. **Premature completion exposure (handoff safety).** `runJob` could set an in-memory
   completed state while final checkpoint/close/commit was still pending. A list/progress
   snapshot could expose it to the handoff coordinator. Snapshots now remain verifying
   with a finalization message while the run is active; only successfully finalized runs
   expose completion. Tests hold commit and close, plus reject completion persistence.
   All three new tests failed before the fix and pass afterward. No original-cancel
   predicate was relaxed; the existing SHA/type/size/eligibility checks remain.
2. **Schedule ordering on browser restart.** Auto-resume could pump jobs before schedule
   reconciliation noticed an elapsed Stop, or before a future Start. Queue initialization
   now checks that window first. Regression tests reproduced both unwanted resume commands;
   a control test preserves authorized auto-resume inside the window. Actual alarm API
   timing remains unverified.
3. **Revoked popup permission blocked restoration.** Reconciliation attempted to apply a
   still-enabled popup feature without contentSettings and aborted before restoring other
   protection/registered pages. It now disables the unavailable feature and restores the
   rest. The regression failed before and passes after. DNR revocation similarly disables
   only unavailable network protection. No permission is silently re-requested.
4. **Cosmetic protection gaps.** A hidden ad container could remain hidden after a form
   was inserted; editable roots and role-main elements were incompletely guarded.
   Related hidden nodes are rechecked once per mutation batch; form/editable/main guards
   restore protected containers. Accepted rule data attributes are observed, and restoration
   preserves newer site-owned display styles. Real DOM regressions cover these paths.
   These guards remain conservative heuristics, not universal login/payment recognition.
5. **Detached-node retention.** Removing a hidden subtree without inserting another node
   could leave it retained in the hidden map and its count stale until later work.
   Removed nodes now restore owned styles and release references immediately during the
   mutation callback. The isolated DOM regression reproduced the retained count first.
6. **Least privilege and documentation.** Cosmetic-only protection no longer requests
   DNR; only enabled network protection needs it. No manifest permission was added.
   Corrected a malformed ABP Markdown table, historical phase status and replaced vague
   checkboxes with reproducible dual-browser cases. This is not a new feature phase.

Initial red tests, intermediate lint failures and final green results are distinct:
new regressions were reproduced, then fixed; lint's non-null assertion failures were
fixed with typed guards/tuples. No assertion was removed to make checks pass.

## Security review and remaining limits

- Brokers validate browser-supplied sender ID/page/frame before mutations. Page scripts
  can request scoped cosmetic configuration/validated selectors, not global settings or
  transfer commands. Offscreen commands require the coordinator identity. No externally
  connectable interface or remote executable filter syntax was introduced.
- Full default download URLs/validators are redacted before durable writes; remembered
  public URLs are explicit opt-in. Filenames, sizes, hashes, staging bytes and public list
  sources remain local metadata. Volatile GET evidence and pending scans contain URLs
  temporarily by design; this is not a claim that the extension never handles a URL.
- Network/DOM code was inspected for logging, form-value reads, eval, remote script loading
  and HTML injection. No telemetry, cookie extraction, password/form reading, automatic
  remote list updates or general browsing-history recorder was found. Zapper reads selected
  attributes; exports may contain user-selected site-specific selectors. Browser-native
  download history is outside PageForge's storage guarantees.
- No new permissions or dependencies. Host checks and never-touch exclusions remain in
  brokers; isolated scripts use explicit grants. Optional popup permission is broad as a
  Chrome API, but only popups on exact chosen hosts are set by PageForge.
- Disk-before-metadata ordering, strict transactions, schema checks, worker lock, bounded
  stream/hash buffers and partial-write handling remain. Tests cover interrupted/changed/
  truncated staging and final commit failure, not every disk fault. Corrupt storage is
  rejected rather than silently trusted; the audit does not certify arbitrary corruption
  recovery or same-size external byte tampering without a trusted expected hash.
- DNR allows never-touch/extension-origin exceptions at higher priority. Static/dynamic/
  session updates are separate transactions; rollback/crash reconciliation can briefly
  under-block. Existing cross-origin frames need reload. Historical match IDs can change
  meaning after recompilation; no URL log or stable lifetime attribution is claimed.
- Cosmetics retain caps (100 queued roots, 500 hidden nodes, 100 matches per subtree,
  200 rules), debounce and cleanup. Rechecks inspect at most 500 retained nodes against
  at most 100 changed roots per callback. Native DOM selector work is not interruptible;
  cooperative budgets are not a hard CPU/RSS guarantee. Overflow roots can be dropped and
  flagged. Simulated cached-page events do not certify real BFCache behavior on every site.

Official API references reviewed: [DNR](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest),
[optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions),
[native content settings](https://developer.chrome.com/docs/extensions/reference/api/contentSettings).
These documents explain API contracts; they do not replace executing the browser tests.

## Memory observations

Both tests generate 524,288,000 bytes and match SHA-256
`2367ed532df33721ba8894ba5f5e85ffd59bb2bd0fb261d95558d30afefc4fa5`.

- Browser worker heap plus ArrayBuffer growth: 13,227,074 bytes (~12.61 MiB), below
  64 MiB; largest network chunk 65,536 bytes; 17.158 s. Total browser RSS unavailable,
  recorded null, not zero. Sampling may miss peaks and excludes browser/OS caches.
- Separate Node RSS growth: 75,390,976 bytes (~71.90 MiB), below 192 MiB;
  largest chunk 65,536 bytes; 5.455 s. Includes fixture server/disk adapter/hash.

See [browser raw result](results/audit/memory-browser.json) and
[Node raw result](results/audit/memory-node.json). These are bounded-memory regressions,
not Internet throughput comparisons. No new speed-gain claim or segment benchmark.

## Files changed

- Runtime: `src/downloads/engine.ts`; `src/background/queue.ts`, `blocker-state.ts`;
  `src/blocker/page/cosmetic.ts`, `selector.ts`; `src/ui/blocker.tsx`.
- Tests: `tests/downloads/engine.test.ts`; `tests/blocker/broker.test.ts`;
  `tests/browser-engine/blocker.spec.ts`; new `tests/integration/startup.test.ts`;
  new `tests/fixtures/blocker-list.txt`.
- Documentation: README, PLAN, both phase reports, this report and
  `docs/results/audit/` raw measurements/command summary.
- No manifest, dependency, core Range/OPFS/hash algorithm, offscreen architecture,
  browser-original cancellation rule, or Phase 5 module was replaced.

## Exact user commands and remaining action

Extract the audited source archive and enter its `pageforge` directory. Node 24 LTS:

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

Use Playwright's **full Chromium** for automated extension loading. Do not substitute
chrome-headless-shell or assume branded Chrome/Edge accepts extension-loading flags.
If an executable override is needed, use `PAGEFORGE_CHROMIUM_PATH` with its actual
absolute path (PowerShell: `$env:PAGEFORGE_CHROMIUM_PATH = 'C:\actual\path\chrome.exe'`).
Remove that override with `Remove-Item Env:PAGEFORGE_CHROMIUM_PATH` before using the
Playwright-installed default. Do not run the automated engine suite concurrently with
an already-running Range fixture server on 4180.

For manual work, in two separate terminals:

```sh
npm run fixtures:range
npm run dev -- --port 5175 --strictPort
```

Load `dist` via Developer mode in separate Chrome/Edge profiles. Run **all numbered
P3/P4 cases**, recording actual outcome/version/OS for each browser. Prioritize original
preservation (P3-15–18), restart/schedule (P3-11–14), output dialogs (P3-09–10), and native
permissions/DNR/popup/recovery (P4-01–06, P4-17–20), because these cannot be established
by the passing DOM/mocked suites. Supply failures with fixture URL/key, case ID and
redacted error. Only actual browser evidence can close either acceptance gate.

Audit commit: `fix: harden Phase 3 and 4 acceptance boundaries`.

## Final browser acceptance continuation

The historical results above are preserved. Use the new
[47-case tracker](FINAL-BROWSER-ACCEPTANCE.md),
[Windows PowerShell guide](WINDOWS-ACCEPTANCE.md), and
[current verification report](FINAL-VERIFICATION.md) for the continuation from c29ced3.
Both browser acceptance gates remain pending; Phase 5 is not authorized.
