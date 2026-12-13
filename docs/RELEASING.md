# GitHub delivery and release procedure

**Current state:** local preparation only. No remote, GitHub repository, tag or release
has been created by this work. The supplied `https://github.com/Gokul-Vinayagam`
identifies an account path; it is not a PageForge repository URL or an authorization
to create one. No OpenDesk repository is reused.

Recommended name for approval: **pageforge**.
Recommended description: **Local-first Chrome/Edge MV3 toolkit with resumable downloads,
opt-in ad/tracker blocking and privacy-focused page tools. No AI, accounts or telemetry.**
The repository README must retain the Phase 3/4 acceptance-pending and future-scope labels.

## Publication prerequisites

1. Confirm the exact copyright holder and final MIT adoption in the
   [proposal](LICENSE-PROPOSAL.md); until then do not create a final LICENSE or
   label the whole repository MIT/open-source. Preserve third-party notices.
2. Supply the exact repository URL and explicit authorization to configure that
   destination/push. Creation, visibility changes, force-push and releases require
   their own explicit authorization. No URL is guessed from the account name.
3. Review `git status --short`, `git log --oneline`, `git remote -v`, proposed files
   and secret scan findings. Exclude node_modules, profiles, credentials, downloaded
   data and local artifacts. Commit history must be preserved.
4. Enable the private security-reporting channel in the intended repository and
   review access/branch protection. Require the Check extension job; no CI badge
   should be shown before a real hosted run exists.

After those decisions, the owner can configure the **approved existing empty
repository** locally. These are instructions, not commands executed by this agent:

```powershell
git status --short
git log -3 --oneline
git remote -v
gh auth login --hostname github.com
gh auth status
# Substitute only the exact repository URL approved by the owner, not an account URL.
git remote add origin 'APPROVED-EXACT-REPOSITORY-URL'
git remote -v
git ls-remote origin
# Review the remote contents/history before pushing; do not overwrite existing history.
git push -u origin main
```

If a remote already exists, stop and compare it rather than adding/changing one.
If the remote has commits, reconcile histories in a reviewed change; never force-push.
Do not paste tokens into chat or commit credential files. No push is authorized by
this checklist alone. The agent cannot authenticate as the user without a configured
session and authorized destination.

## Acceptance candidate versus release

The existing version is **0.4.0** in package and manifest. Source checkpoints and
candidate ZIPs are not published releases. No tag is created during preparation.
Keep [CHANGELOG.md](../CHANGELOG.md) factual; use an unreleased section until publication.

For a release candidate, from a clean checkout use Node 24 and the
[Windows commands](WINDOWS-ACCEPTANCE.md) or CI to run sequentially:
`npm ci`, `npm run check`, `npm run test:engine-browser`, `npm run test:memory`,
`npm run test:preview`, `npm run test:e2e`, `npm run package`.
Select full extension-capable Chromium explicitly. Preserve earlier outputs.
A blocked E2E remains a blocked gate; a green build is not browser acceptance.

Before calling Phase 3/4 accepted, complete every required Chrome and Edge tracker
substep and local full-extension E2E. Before a final-project release, Phase 5 must be
explicitly authorized, implemented and accepted with all retained original scope.
Verify ZIP CRC, manifest/version/default-disabled rules, third-party notices and
absence of remote code/secrets. Record SHA-256 checksums of delivered files.

Only after owner release authorization should a version/tag and GitHub release be
created. Upload the tested ZIP, source/provenance and accurate notes; state supported
browser evidence and known limits. Store submission is separate and not promised.

## CI behavior

The workflow uses Node 24, read-only repository permissions and nonpersistent checkout
credentials. Suites run sequentially with full Chromium; each gets a distinct output
directory so later tests do not erase earlier evidence. Memory results and package
artifacts are retained even on failure; successful unpacked builds are separate.
A failed suite prevents claiming a successful candidate. Hosted execution remains
unverified until the repository is published and its actual run is inspected.
