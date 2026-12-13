# Changelog

Changes below describe local source delivery. No GitHub release or version tag is
claimed. Package/manifest version remains 0.4.0; Phase 3/4 acceptance is pending.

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
