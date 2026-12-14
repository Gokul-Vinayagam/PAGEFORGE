# Changelog

Changes below describe local repository delivery. No GitHub release or push has
been performed without user authorization.

## Unreleased — repository presentation review

- Add original vector branding, README, architecture/privacy illustrations and a local review package.
- Add the owner-directed proprietary notice, preserving all prior file-specific and third-party notices.
- Clarify source publication and FFmpeg binary distribution gates; retain the historical MIT proposal as superseded.
- Remove automatic CI artifact uploads during the licensing hold while retaining verification and packaging steps.
- Keep application code, tests, permissions, dependencies and acceptance results unchanged.

## 0.5.0 — local Phase 5 delivery (`main`)

- **5A Page Editor:** Shadow DOM visual picker, stable selector generator, live style panel, per-origin IDB rules, SPA observer reapply, Undo last/all, and broken-selector diagnostics (`src/editor/`, `editor.html`).
- **5B Userscripts & One-Click Tools:** Code-split CodeMirror 6 + Lezer CSS/JS linting, `.user.js` parser executing strictly in MV3 `chrome.userScripts` `USER_SCRIPT` world, plus smart dark mode, reader view, text zoom, copy/selection restoration, and visible expansion toggles (`src/userscripts/`, `src/oneclick/`, `scripts.html`).
- **5C Media & Local FFmpeg WASM:** Opt-in observational `webRequest` stream monitor, direct segmented download routing, pure-TS HLS/DASH parser with explicit encryption/DRM refusal, and bounded local `@ffmpeg/core` copy remux worker (256 MiB / 1000 segment ceiling) (`src/media/`, `media.html`).
- **5D Site Modules:** Isolated, opt-in (OFF by default) adapters for YouTube, Netflix, JioHotstar, and Spotify with health/outdated diagnostics (`src/modules/`).
- **5E Power Tools & Command Palette:** `0.1x–16x` HTML5 video controller + A–B loop/PiP/frame PNG, viewport/region/full-page PNG + pure-TS `%PDF-1.4` export, opt-in `tabs` session/duplicate/suspend manager, link/image Markdown & dimension gallery, clipboard tracking cleaner, opt-in DNR param/HTTPS/UA rules (`id >= 200_000`), and `Ctrl+Shift+K` Command Palette (`src/powertools/`, `tools.html`).
- **5F & 5G Polish, Licensing & Optional Native Helper:** `React.lazy` UI code splitting, responsive dark/light accessibility checks, 223-package dependency license audit + notices (explicit `GPL-2.0-or-later` notice for `@ffmpeg/core`), and optional allowlisted Node Native Messaging helper (`native-host/`).
- **Phase 3/4 Reliability Fixes:** `ensurePermissions` fast-path to prevent duplicate Chrome 158 host prompts, live permission state listeners on grant lists, `try/finally` busy-state cleanup, and Zapper Undo race fix (`src/shared/permissions.ts`, `src/background/blocker.ts`).

## Unreleased — Windows acceptance & browser fixes

- Fix initial settings seeding (`oldValue: undefined`) triggering `queue.pauseAll()` on fresh profiles (`src/background/index.ts`, `tests/integration/storage-init-queue.test.ts`).
- Fix `||host/path` DNR compilation to match explicit ports such as `:4180` and `:5175` via `requestDomains` (`src/blocker/parser.ts`, `public/rules/trackers.json`).
- Fix `Blocker` UI initial-load race and stale status clearing (`src/ui/blocker.tsx`).
- Move `declarativeNetRequest` to required MV3 `permissions` for static `rule_resources` so unmodified `dist/` loads in Chrome 158 and Edge 159 while keeping `ads`/`trackers` disabled by default (`public/manifest.json`).
- Include explicit `resourceTypes` (including `main_frame`) on `config.blocklist` DNR rules so domain blocklists block top-level navigations (`src/blocker/compile.ts`).
- Verify `npm run check` (158 tests / 24 files), `test:engine-browser` (15), `test:memory` (500 MiB), `test:preview` (5), `test:e2e` (14), `npm run package`, and 16 / 94 zero-prompt Chrome 158 + Edge 159 acceptance cases (`docs/FINAL-BROWSER-ACCEPTANCE.md`).

## Unreleased — GitHub preparation

- Consolidate the original remaining roadmap into final Phase 5, preserving scope
  and optional helper status; no Phase 5 implementation.
- Add contribution/security/compatibility/feature/release guidance, issue and PR
  templates, screenshot placeholders and proposed MIT review materials.
- Preserve independent browser-suite CI outputs and always upload available evidence.
- Include complete third-party notices in the packaged extension.
- Reuse unchanged verified runtime evidence; retain all 94 manual NOT TESTED fields.

## 0.4.0 — local acceptance candidate

- `9c41992`: opt-in network/cosmetic blocker, dashboard, safe ABP subset, manual
  filter lists, site exceptions, native popup policy, diagnostics and Element Zapper.
- `c29ced3`: completion/finalization safety, startup schedule, permission restoration
  and protected cosmetic-content regressions fixed.
- `482bff3`: unrelated API permission removal no longer pauses authorized downloads;
  eight regression cases and the full dual-browser acceptance procedure added.

## 0.3.0 — local integration checkpoint

- `596c26d`: conservative download handoff, context menus, durable queue/scheduler,
  link/batch workflows and session privacy. Browser acceptance remains pending.

## Earlier accepted phases

- `5ca44a4`: Phase 2 streaming segmented engine, OPFS recovery, hash and exports.
- `6673937`: Phase 1 Manifest V3 foundation, pages, settings, tooling and fixtures.
- Phase 1/2 Chrome/Edge acceptance was reported by the user; it does not accept later changes.
