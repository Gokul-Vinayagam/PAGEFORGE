# PageForge implementation plan

Local-only Chrome/Edge Manifest V3 extension. No AI, API keys, accounts, telemetry,
remote configuration, or application server. Complete phases in order and commit
at each boundary. Phase 11 is optional. Phase 2 is authorized in this delivery. Do not begin Phase 3.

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

- [ ] Phase 2 acceptance: Chrome + Edge manual checklist and full packaged-extension
      Playwright run. Browser worker/OPFS tests pass here; full Chromium launch is
      blocked by the sandbox profile-socket restriction. See `docs/PHASE-2.md`.

## Phase 3 — Download integration

- [ ] Opt-in downloads interception, type filters, filename handling, context menu.
- [ ] Link collection and selection, URL list/pattern expansion, categories/search/open actions.
- [ ] Persistent queue, concurrency, schedule start/stop, failed-download retry.
- [ ] Explicit per-origin grants; best-effort same-session credentials; native-download fallback.
- [ ] Validate, document manual queue/interception checks, commit.

## Phase 4 — Blocker

- [ ] Build-time static DNR lists; licensed/provenanced EasyList/EasyPrivacy-format inputs.
- [ ] Worker safe-subset ABP parser; quota-aware custom dynamic rules; versions and explicit updates.
- [ ] Cosmetic selectors at document_start; late-element observer; allowlist/site toggles/count badge.
- [ ] Best-effort popup/redirect controls and cosmetic consent/newsletter/anti-adblock overlay removal.
- [ ] Validate, document fixture/news-site checks and unsupported syntax, commit.

## Phase 5 — Page editor

- [ ] Picker with hide/remove/block-similar/style actions; stable selector generator and match warnings.
- [ ] Live visual style panel; IndexedDB edits {id, origin, path pattern, type, payload, enabled}.
- [ ] Undo last/all; SPA reapply; possibly-broken selectors; per-origin permissions.
- [ ] Validate, document dynamic-page/edit persistence checks, commit.

## Phase 6 — Userscripts, CSS editor, one-click tools

- [ ] Bundled CodeMirror/Monaco; CSS/JS syntax diagnostics; JSON import/export with schema validation.
- [ ] .user.js metadata (@match/@include/@run-at), install warning, enable/disable and toggle guidance.
- [ ] User JS exclusively via chrome.userScripts USER_SCRIPT world; no eval or main-world fallback.
- [ ] Dark mode with media preservation/tuning, bigger text, reader, hide sidebar/sticky elements.
- [ ] Enable copy/right click/selection, width limits, expand comments/read-more, cosmetic overlays only.
- [ ] Validate, document Wikipedia/reader/userscript checks, commit.

## Phase 7 — Media

- [ ] Observational webRequest detection; per-tab list/badge; direct file download routing.
- [ ] HLS/DASH manifests and quality selection; refuse encrypted/DRM streams clearly.
- [ ] Parallel segments and locally bundled ffmpeg.wasm remux in offscreen/worker context.
- [ ] Bounded memory/storage design and cancellation; no core YouTube extraction.
- [ ] Validate against local clear/encrypted fixtures, document stream tests, commit.

## Phase 8 — Site modules

- [ ] Isolated src/modules/ adapters: YouTube, Netflix, JioHotstar, Spotify.
- [ ] Cosmetic promos/skip buttons; best-effort mute/speed restore; no stream/DRM interference.
- [ ] Opt-in modules, health checks/outdated status; fixture tests and breakage documentation.
- [ ] Validate, document exact manual site checks, commit.

## Phase 9 — Power tools

- [ ] Video speed 0.1x–16x, shortcuts/site memory/iframes; PiP, loop, A–B, frame capture.
- [ ] Full/selected screenshots PNG/PDF; explicit capture permissions.
- [ ] Suspend inactive tabs, close duplicates, local session save/restore.
- [ ] Selected links, link/image extraction, Markdown copy, image gallery/size filter/bulk downloads.
- [ ] Tracking-URL cleaner, opt-in HTTPS/parameter rules and per-site user-agent switcher.
- [ ] Ctrl+Shift+K command palette with discoverable actions.
- [ ] Validate, document media/capture/tab checks, commit.

## Phase 10 — Polish

- [ ] Accessible UI/UX, dark/light themes, final icons, full extension e2e suite.
- [ ] Store screenshots, scripted demo GIF capture, distribution package and license audit.
- [ ] Architecture/permission/privacy review; README limitations and manual regression checklist.
- [ ] Validate Chrome and Edge, record versions/results, commit.

## Phase 11 — Optional native helper (only after 1–10 work)

- [ ] Explicitly opt-in Node/Rust Native Messaging host, authenticated message schema/install guide.
- [ ] Native filesystem/ffmpeg and larger-file transfers; benchmark before speed claims.
- [ ] Validate host/extension boundary, document install/removal/manual tests, commit.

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
  trust decision. Revisit this with the user before Phase 6 if the no-network rule must cover it.
- Bundled ffmpeg.wasm may buffer substantial data; OPFS alone does not make a remux zero-copy.
  Establish memory limits before Phase 7; fall back honestly instead of promising arbitrary size.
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
is blocked here; its manual acceptance gate remains open. Phase 2 commit:
`feat: add persistent segmented download engine (phase 2)`. Phase 3 is not started.
