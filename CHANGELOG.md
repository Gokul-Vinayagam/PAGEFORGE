# Changelog

Changes below describe local source delivery. No GitHub release or version tag is
claimed. Package/manifest version remains 0.4.0; Phase 3/4 acceptance is pending.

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
