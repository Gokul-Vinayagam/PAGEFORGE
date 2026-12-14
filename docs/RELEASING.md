> **Owner decision — 2026-12-14:** Source publication to
> `Gokul-Vinayagam/PAGEFORGE` is authorized. The owner created the public repository.
> Remaining human browser acceptance does not block this clearly labeled source
> preview. The FFmpeg binary hold, prior-notice exceptions and separate binary/store
> distribution approvals remain. Earlier review gates below are retained as history;
> check the live repository and release draft for actual publication status.

# Release gates — v0.5.0

**State: local source review. No public repository, push, tag, release or store
submission has been performed by this preparation.** Target after explicit approval:
`https://github.com/Gokul-Vinayagam/PAGEFORGE`, preferred visibility Public.

## Gate 1 — review the source presentation

Review [README](../README.md), [branding](assets/README.md), [LICENSE](../LICENSE),
[third-party exceptions](THIRD-PARTY.md), [verification](launch/VERIFICATION.md),
and the exact file manifest / commit supplied with the source ZIP. The proposed root
notice is all rights reserved; the former MIT proposal is superseded.

Public GitHub repositories can be viewed and forked under GitHub's terms. An
all-rights-reserved notice does not provide confidentiality or revoke existing
file-specific licenses. Confirm this tradeoff before approving public visibility.

## Gate 2 — resolve licensing questions

Do not treat source-only packaging as proof that the GPL integration is legally
separate. Obtain qualified review of the intended proprietary terms and combined-work
questions. Preserve all existing notices. No runtime architecture or component was
changed as part of this presentation.

**Compiled FFmpeg distribution remains blocked.** Public packages on `https://pageforge-extension.web.app` and in `downloads/` (`npm run release:pack`) omit `@ffmpeg/core` (`GPL-2.0-or-later`) and `'wasm-unsafe-eval'`, keeping only MIT third-party runtime notices while disabling `Remux locally (FFmpeg WASM)` cleanly. Full local builds (`npm run package` -> `artifacts/pageforge-extension.zip`) still copy `dist/ffmpeg/` and **must not be redistributed publicly** until corresponding-source obligations for FFmpeg `5.1.4`, `libx264`, `libx265`, and build scripts are resolved (or replaced by a compliant LGPL-2.1 `-c copy` WASM build). See [FFMPEG-LICENSING.md](FFMPEG-LICENSING.md) and [DISTRIBUTOR-COMPLIANCE.md](DISTRIBUTOR-COMPLIANCE.md).

No alternative core, feature removal, licensing conversion or binary release is
approved by this document. Any implementation change needs separate authorization.

## Gate 3 — confirm product evidence

Preserve the [acceptance tracker](FINAL-BROWSER-ACCEPTANCE.md). Its pending human
permission prompts, file pickers, restart cases and other substeps cannot be accepted
from screenshots or mock tests. Re-run applicable suites when implementation changes;
do not claim that this documentation task repeated them.

## Gate 4 — explicit publishing approval

After review, the owner must approve the **exact commit**, destination and visibility
before repository creation, remote configuration or push. No such actions are executed
by these instructions. A source push is distinct from permission to publish binaries,
create a tag, make a release or submit to a browser store.

The CI workflow retains existing checks and local packaging validation but uploads
**no build or test artifacts** during the distribution hold. This prevents binary
release through `dist`, packaging output or unexpected files embedded in test archives.
Logs remain available in a future hosted run. Enable artifact publication only after
reviewing exact contents and obtaining authorization.

## Gate 5 — release separately

Only after licensing, browser acceptance and distribution approvals: verify archive
contents and checksums, verify hosted CI, approve final release notes and create the
approved tag/release. No release-complete or store-approved badge should appear before
there is actual evidence.
