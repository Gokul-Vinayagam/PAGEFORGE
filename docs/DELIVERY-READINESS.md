> **Historical baseline report.** Its claims below were supplied with the upload,
> not rerun during this presentation task. Copyright direction is now all rights
> reserved for original material, with prior-grant and third-party exceptions.
> No compiled archive is included in the new source review delivery. References to
> MIT release strategies are superseded by [current release gates](RELEASING.md).
> See [current verification](launch/VERIFICATION.md) for missing evidence and pending
> acceptance rather than treating this historical summary as launch clearance.

# Delivery readiness report (`v0.5.0`)

**Branch / baseline:** `main` (`v0.5.0`, implementing all 5 phases cleanly).
**Previous Phase 1–4 acceptance & GitHub prep:** Preserved in git history; all five
planned roadmap phases are now implemented and verified locally on Windows 11.

## What Is Verified & Ready

- **Codebase & tests:** All automated checks (`check`, `test:preview`, `test:e2e`,
  `test:engine-browser`, `test:memory`, `package`) and live isolated **Chrome `158.0.8127.108`**
  - **Edge `159.0.4402.55`** `dist/` unpacked verifications pass with `0` page errors and
    `0` unprompted web requests.
- **Documentation suite:** [README.md](../README.md), [PLAN.md](../PLAN.md),
  [CHANGELOG.md](../CHANGELOG.md), [FEATURES.md](FEATURES.md), [PHASE-5.md](PHASE-5.md),
  [PRIVACY.md](PRIVACY.md), [SECURITY.md](../SECURITY.md), [CONTRIBUTING.md](../CONTRIBUTING.md),
  [BROWSER-COMPATIBILITY.md](BROWSER-COMPATIBILITY.md), [FFMPEG-LICENSING.md](FFMPEG-LICENSING.md),
  [RELEASE-NOTES-v0.5.0.md](RELEASE-NOTES-v0.5.0.md), [GITHUB-LAUNCH.md](GITHUB-LAUNCH.md),
  and genuine UI captures in [docs/screenshots](screenshots/).
- **Third-party notices & licenses:** Cleanly audited across all `223` lockfile entries in
  [dependency-licenses.json](dependency-licenses.json) and bundled into
  [THIRD-PARTY-NOTICES.txt](../public/THIRD-PARTY-NOTICES.txt), including full verbatim
  GNU GPL v2.0 license text and build configuration provenance for `@ffmpeg/core@0.12.10`.
- **Clean deliverables:** `artifacts/pageforge-extension.zip`, `artifacts/pageforge-source.zip`
  (with full Git history), and `artifacts/SHA256SUMS.txt`.

## Remaining Human Decisions Before Publication

1. **License / Copyright Holder Confirmation:** Approve copyright holder string and finalize
   root `LICENSE` ([LICENSE-PROPOSAL.md](LICENSE-PROPOSAL.md)).
2. **`@ffmpeg/core` Binary Distribution Choice:** Decide between MIT store split / LGPL `-c copy`
   WASM rebuild / full GPLv2+ corresponding-source release package before uploading public binaries
   ([FFMPEG-LICENSING.md](FFMPEG-LICENSING.md)).
3. **Optional Interactive OS/Browser Manual Prompts:** Confirm native permission dialogs, OS
   folder picker export, Chrome/Edge `Allow User Scripts` toggle, Edge shortcut customization,
   and optional HKCU native host install when manually testing unpacked builds ([FINAL-BROWSER-ACCEPTANCE.md](FINAL-BROWSER-ACCEPTANCE.md)).
4. **Remote Push & Release:** Authorize exact GitHub destination URL and push / GitHub Release
   creation separately through Astra.
