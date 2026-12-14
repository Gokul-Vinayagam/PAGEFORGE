> **Current launch status — 2026-12-13:** The uploaded v0.5.0 baseline contains the
> five-phase implementation. Older authorization and MIT-proposal entries below are
> historical records, not current instructions. This task changes presentation only.
> The owner has directed an all-rights-reserved notice for original material; prior
> grants and third-party licenses remain intact. Target `Gokul-Vinayagam/PAGEFORGE` is
> authorized for public source publication; live GitHub records show publication status.
> Browser case results are unchanged. See
> [launch review](docs/launch/REVIEW.md) and [release gates](docs/RELEASING.md).

# PageForge implementation plan

Local-only Chrome/Edge Manifest V3 extension. No AI, API keys, accounts, telemetry,
remote configuration, or application server. The project has **five planned phases**, all
now implemented locally (`v0.5.0`) and documented in `docs/PHASE-1.md` through
`docs/PHASE-5.md`. Browser prompts requiring explicit human interaction are listed in
`docs/FINAL-BROWSER-ACCEPTANCE.md` and the final verification handoff.

## Phase 1 — Skeleton

- [x] Strict TypeScript, Vite, React popup, options, downloads manager shell.
- [x] MV3 manifest, event-driven service worker, gesture-injected Shadow DOM content script.
- [x] Validated local settings, theme, editable never-touch domains, least-privilege permissions.
- [x] Build, lint, unit tests, local-fixture Playwright smoke test, CI.
- [x] README: setup, architecture, permission rationale, privacy, limits, manual checks.
- [x] Run checks, record outcomes, commit phase.

- [x] Phase 1 acceptance completed by the user on Chrome and Edge, including the
      manual checklist and `npm run test:e2e` (reported 2026-12-09). No failures reported.

## Phase 2 — Download engine

- [x] HEAD/Range validation; 1–16 segments; backoff, pause/resume/cancel; speed and host caps.
- [x] IndexedDB segment state; OPFS streaming; user-selected output; bounded small-file fallback.
- [x] Restart recovery with ETag/Last-Modified validation; optional SHA-256; manager progress/ETA.
- [x] Local Range-capable server tests (200 fallback, 206, 416, changed validators, failures).
- [x] Document run/manual checks (large file, pause/resume, restart), validate, commit.

- [x] Phase 2 acceptance completed by the user on Chrome and Edge, including the
      manual checklist, `npm run check`, `test:engine-browser`, `test:memory`, and
      `test:e2e` (reported 2026-12-09). No failures reported. The earlier environment
      limitation in `docs/PHASE-2.md` remains part of that delivery record.

## Phase 3 — Download integration

- [x] Record Phase 2 acceptance; review API constraints and continue with the documented conservative handoff.
- [x] Opt-in interception OFF by default; type/size/domain/never-touch filters; final URL and suggested filename.
- [x] Keep originals running through complete candidate validation; fallback for uncertain/auth/one-time requests.
- [x] Context menu for links/images/media; optional host grant in the visible manager when needed.
- [x] Persistent queue, 1–8 concurrent jobs, pause/resume all, retry/backoff, opt-in durable auto-resume.
- [x] Optional alarms start/stop scheduler; browser-running and delayed-alarm limits documented.
- [x] User-invoked activeTab link scan, bounded regex worker, selectable links and existing size hints.
- [x] URL list/pattern preview and 200-URL cap; categories/search/output actions/host-grant management.
- [x] Browser-managed session cookies, private URL redaction, no captured auth headers/cookies/bodies.
- [x] Layer tests, local fixtures, README and `docs/PHASE-3.md`; commit completed phase.
- [ ] Phase 3 acceptance: Chrome + Edge manual checklist and packaged-extension E2E.
      The full Chromium launch is blocked here by the profile-socket restriction;
      passing worker/OPFS/queue tests do not replace browser API acceptance.

## Phase 4 — Blocker

- [x] Inspect existing source and phase reports; establish 113-test Phase 3 baseline; create implementation plan first.
- [x] Build-time original/provenanced static ad/tracker sets; bounded ABP subset parser worker, explicit unsupported diagnostics.
- [x] Dynamic/session DNR rules, quotas, exceptions, opt-in network controls, native action badge and URL-free requested matches.
- [x] Reversible cosmetic rules, scoped/debounced observer, guarded forms/main content, SPA and cached-page lifecycle.
- [x] Phase 4 Shadow DOM zapper: hover, stable selectors, match-count preview, hide once/permanent/similar and undo.
- [x] Selected-host native popup protection, explicit consent/promotional overlay hiding; no stream or authentication manipulation.
- [x] Dashboard, list preview/manual updates, versions/hash, site controls, pause/restoration, diagnostics and config import/export.
- [x] Local parser/policy/broker/quota tests, real DOM/performance fixtures and existing download regression suite.
- [x] Documentation, exact commands, separate manual browser checklists and phase commit.
- [ ] Chrome + Edge manual acceptance and packaged DNR/browser API E2E. Full Chromium startup is blocked here.
- [ ] Real-world site effectiveness measurements: not performed and not claimed.

## Phase 5 — Final feature delivery (`v0.5.0` implemented locally)

Consolidates all originally planned Phase 5–11 capabilities into Phase 5 without
removing features (`docs/PHASE-5.md`).

### 5A — Page editor

- [x] Picker with hide/remove/block-similar/style actions; stable selector generator and match warnings.
- [x] Live visual style panel; IndexedDB edits `{id, origin, path pattern, type, payload, enabled}`.
- [x] Undo last/all; SPA reapply; broken-selector diagnostics; per-origin permissions.
- [x] Unit and Playwright Chrome extension E2E verified (`tests/editor/editor.test.ts`, `tests/e2e/phase5-editor-tools.spec.ts`).

### 5B — Userscripts, CSS editor, one-click tools

- [x] Bundled CodeMirror 6 + Lezer CSS/JS live syntax diagnostics; JSON import/export with schema validation.
- [x] `.user.js` metadata (`@match`/`@include`/`@run-at`), install warning, enable/disable and browser toggle guidance.
- [x] User JS exclusively via `chrome.userScripts` `USER_SCRIPT` world; zero `eval` or `MAIN` world fallback.
- [x] Smart dark mode with media preservation/tuning, bigger text, reader, hide sidebar/sticky elements.
- [x] Enable copy/right-click/selection, width limits, expand comments/read-more, cosmetic overlays only.
- [x] Unit and Playwright Chrome extension E2E verified (`tests/userscripts/`, `tests/oneclick/`, `tests/e2e/phase5-editor-tools.spec.ts`).

### 5C — Media

- [x] Observational `webRequest` detection (OFF by default); session list/badge; direct file download routing.
- [x] HLS/DASH manifests and quality selection; explicit encryption/DRM refusal (`EXT-X-KEY != NONE`, `<ContentProtection>`).
- [x] Bounded parallel segments (`MAX_MEDIA_SEGMENTS = 1000`, `MAX_REMUX_BYTES = 256 MiB`) and locally bundled `@ffmpeg/core` copy remux inside worker, with cancellation.
- [x] Verified against clear/encrypted local fixtures and live FFmpeg WASM remux (`tests/media/media.test.ts`, `tests/e2e/phase5-media-tools.spec.ts`).

### 5D — Site modules

- [x] Isolated `src/modules/` adapters: YouTube, Netflix, JioHotstar, Spotify (all OFF by default).
- [x] Cosmetic promos/skip buttons; best-effort mute/speed restoration; no stream/DRM modification.
- [x] Opt-in per-host modules, health checks/outdated diagnostics (`healthy` vs `outdated`), and Chromium fixture tests (`tests/browser-engine/phase5-dom-adapters.spec.ts`).

### 5E — Power tools

- [x] Video speed `0.1x–16x`, shortcuts/site memory/iframes; PiP, loop, A–B repeat, frame PNG capture.
- [x] Viewport, region-crop, and full-page scroll-stitch PNG + pure-TS `%PDF-1.4` export.
- [x] Opt-in `tabs` suspend inactive tabs, close duplicates, local session save/restore.
- [x] Link/image extraction, Markdown copy, image gallery with dimension filter and bulk download queueing.
- [x] Tracking-URL cleaner, opt-in DNR HTTPS/parameter rules, and per-site User-Agent DNR switcher.
- [x] `Ctrl+Shift+K` Command Palette (with Edge `edge://extensions/shortcuts` guidance).
- [x] Unit and Playwright Chrome extension E2E verified (`tests/powertools/`, `tests/e2e/phase5-media-tools.spec.ts`).

### 5F — Polish and final browser/store delivery

- [x] Code-split UI chunks (`React.lazy`), accessible/dark/light responsive checks, full automated suites.
- [x] Updated dependency audit & notices (`223` packages, explicit `@ffmpeg/core` GPL-2.0-or-later notice).
- [ ] Real Chrome/Edge screenshots and manual native prompt / `Allow User Scripts` toggle acceptance (in progress / consolidated human sign-off).

### 5G — Optional native helper

- [x] Explicitly opt-in Node Native Messaging host (`native-host/host.mjs`), allowlisted schema (`ping`, `capabilities`, `hashFile`), HKCU install/uninstall scripts, and boundary tests (`tests/native-host/host.test.ts`).
- [ ] Optional user OS install (`install-windows.ps1`) and manual native ping verification on user's machine.

## Design gates before affected phases

- Browser fetch cannot promise arbitrary cookie/auth/referrer replay. Use browser-managed
  credentials where permitted, never persist secrets, and offer the browser's original
  download when a protected request cannot be reproduced. Do not work around origin/security rules.
- Offscreen documents cannot show a folder picker and only expose runtime extension APIs.
  Obtain a user gesture in a visible extension page for a directory grant; use OPFS for staging.
- An offscreen document is not an immortal process. Persist recovery state; do not keep the
  service worker artificially alive. Add offscreen/worker code only with a real Phase 2 use case.
- DNR has quotas and cannot reproduce every ABP rule. Reject/report unsupported syntax; never
  imply full uBlock/IDM parity. Production per-site counts must use supported DNR mechanisms.
- User scripts may perform their own network/DOM operations despite world isolation. Proposed
  policy: PageForge ships no networked scripts; locally imported user code is a separate explicit
  trust decision. Revisit this with the user before Phase 5B if the no-network rule must cover it.
- Bundled ffmpeg.wasm may buffer substantial data; OPFS alone does not make a remux zero-copy.
  Establish memory limits before Phase 5C; fall back honestly instead of promising arbitrary size.
- Store acceptance of this multi-feature scope is not guaranteed. Review single-purpose,
  user-code and permissions policies before distribution; propose a narrower core/companion
  split if necessary. No advanced site extractor or policy bypass is in this skeleton.

## Delivery log

Phase 1 committed as `6673937` — `feat: scaffold PageForge MV3 extension (phase 1)`.
Lint/format, strict TypeScript, build, 48 unit tests and 3 UI preview tests pass.
Packaged-extension e2e cannot start here because the sandbox denies Chromium's profile
socket in this environment. See the original `docs/PHASE-1.md` delivery record.
Phase 1 acceptance is now complete based on the user's Chrome/Edge and e2e results.
Phase 2 implemented: durable segmented engine, streaming OPFS, worker/offscreen host,
manual manager, recovery, SHA-256, and bounded export. 91 Vitest tests, 3 real-browser
engine tests, and 3 preview tests pass. Generated 500 MiB memory tests and 1/4/8
segment benchmarks ran; raw results are in `docs/results/`. Full extension launch
was blocked in that delivery environment. Phase 2 committed as `5ca44a4`:
`feat: add persistent segmented download engine (phase 2)`. The user subsequently
completed the Phase 2 Chrome/Edge manual gate and all requested automated commands.
Phase 3 implemented after the user instructed continuation with conservative handoff.
Interception, queue/scheduler, link/batch workflows and session-credential safeguards
are documented in `docs/PHASE-3.md`, including checks run versus blocked. Commit:
`feat: integrate downloads with durable queue and browser workflows (phase 3)`.
Phase 3 manual acceptance remains open. Phase 4 proceeded under the user's explicit
instruction. Its local blocker implementation is delivered as
`feat: add local declarative and cosmetic blocker (phase 4)`; browser API and manual
acceptance remain open. No Phase 5 or site-specific media work was started.

## Phase 3 + Phase 4 acceptance audit — 2026-12-10

- [x] Review real implementation, fixtures, permissions, message boundaries and documented criteria.
- [x] Reproduce/fix completion-before-finalization exposure, expired-stop auto-resume race,
      popup-permission restoration failure and cosmetic protection gaps; add regression tests.
- [x] Reduce cosmetic-only permission requests, preserve the existing feature set, run available checks.
- [x] Add numbered dual-browser cases with preconditions/actions/expected/actual/status and current audit report.
- [ ] Phase 3 accepted: pending real Chrome/Edge browser API and manual verification.
- [ ] Phase 4 accepted: pending real Chrome/Edge browser API and manual verification.
- [ ] Full extension E2E: BLOCKED before assertions by the environment's profile socket restriction.
- [ ] User's Chrome and Edge checklist execution: NOT TESTED; user action required.

See [docs/ACCEPTANCE-AUDIT.md](docs/ACCEPTANCE-AUDIT.md) for exact automated evidence,
remaining checks and fixes. Phase 1/2 user acceptance is preserved; Phase 5 remains
unauthorized. No acceptance box was checked based solely on local fixtures or mocks.

## Final browser acceptance preparation — 2026-12-10

- [x] Preserve c29ced3 history and historical results; run verification in an isolated source snapshot.
- [x] Reproduce and fix unrelated API-permission revocation pausing downloads, with regression tests (FB-01).
- [x] Prepare all 47 Chrome/Edge cases in [FINAL-BROWSER-ACCEPTANCE.md](docs/FINAL-BROWSER-ACCEPTANCE.md) and a [Windows guide](docs/WINDOWS-ACCEPTANCE.md).
- [ ] Phase 3 actual Chrome and Edge acceptance: pending user execution.
- [ ] Phase 4 actual Chrome and Edge acceptance: pending user execution.

Current automated evidence and the full-Chromium startup blocker are recorded in
[FINAL-VERIFICATION.md](docs/FINAL-VERIFICATION.md). No permission was added;
Phase 5 remains **NOT AUTHORIZED**.

## GitHub delivery preparation — 2026-12-13

- [x] Reuse unchanged test-input evidence; retain all 94 manual result fields as NOT TESTED.
- [x] Consolidate original remaining features into final Phase 5 without implementing them.
- [x] Prepare contribution/security/release documentation, issue templates and CI evidence retention.
- [ ] Confirm copyright holder and final MIT adoption; proposal only, no root LICENSE.
- [ ] Obtain exact repository URL and publication authorization; no remote or push.
- [ ] Complete Phase 3/4 actual Chrome and Edge acceptance, then request Phase 5 authorization.

## Windows acceptance & browser verification — 2026-12-13

- [x] Fix fresh-profile `neverTouch` storage seeding pausing the download queue (`src/background/index.ts`), port-aware `||host/path` DNR matching (`src/blocker/parser.ts`), blocker initial-load race (`src/ui/blocker.tsx`), MV3 `declarativeNetRequest` manifest placement (`public/manifest.json`), and `main_frame` navigation blocking on domain blocklists (`src/blocker/compile.ts`).
- [x] Pass full automated verification (`npm run check` with 158 unit/integration tests, `test:engine-browser` 15 tests, `test:memory`, `test:preview` 5 tests, `test:e2e` 14 tests, `npm run package`).
- [x] Run zero-prompt acceptance checks against unmodified `dist/` in real Chrome `158.0.8127.108` and Edge `159.0.4402.55` (`8 / 47` PASS per browser, `16 / 94` total, plus `3` partial cases per browser).
- [ ] Complete remaining `39` Chrome and `39` Edge cases requiring user permission grants, OS folder picker, toolbar `activeTab` gestures, or manual `chrome://extensions` persistence before authorizing Phase 5.
