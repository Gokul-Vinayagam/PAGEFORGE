# GitHub delivery & release procedure (`v0.5.0`)

**Current state:** Local release preparation complete (`v0.5.0`); no Git remote, tag,
public GitHub release, or extension store submission has been executed by this work.
Publishing actions require explicit authorization from the repository owner / Astra.

Recommended repository name: **`pageforge`**
Recommended GitHub description:

> **Local-first Chrome/Edge MV3 toolkit: resumable segmented downloads, opt-in ad/tracker blocker, page/userscript editor, local FFmpeg media remuxing, and privacy power tools. Zero telemetry or accounts.**

## Pre-Publication Checklist for Astra / Owner

1. **Confirm Project License ([LICENSE-PROPOSAL.md](LICENSE-PROPOSAL.md)):**
   - Replace `[CONFIRMED COPYRIGHT HOLDER]` if adopting root MIT `LICENSE` and set `package.json` metadata.
   - Keep `public/THIRD-PARTY-NOTICES.txt` intact (`25` MIT runtime dependencies + verbatim `GPL-2.0-or-later` notice for `@ffmpeg/core@0.12.10`).
2. **Public Store / End-User Packages vs Full Local WASM Build ([FFMPEG-LICENSING.md](FFMPEG-LICENSING.md), [DISTRIBUTOR-COMPLIANCE.md](DISTRIBUTOR-COMPLIANCE.md)):**
   - **Store-Safe Public Release (`npm run release:pack` → `release/v0.5.0/`):** Generates `pageforge-chrome-v0.5.0.zip` and `pageforge-edge-v0.5.0.zip` with `@ffmpeg/core` (`GPL-2.0-or-later`) and `'wasm-unsafe-eval'` **excluded**, `THIRD-PARTY-NOTICES.txt` cleaned to MIT dependencies only, `ffmpeg-status.json` set to `{"bundled":false}`, and Edge `Alt+Shift+K` shortcut set, alongside `INSTALL.md`, `PRIVACY.md`, `CHANGELOG.md`, `VERSION.json`, `SHA256SUMS.txt`, and `store-submission/` listings + `1280x800` screenshots.
   - **Git Source Repo / `artifacts/pageforge-source.zip`:** Pure source archive (contains zero binary FFmpeg/WASM assets).
   - **Full Local `artifacts/pageforge-extension.zip` (`npm run package`):** Bundles `dist/ffmpeg/ffmpeg-core.wasm` (`--enable-gpl`, FFmpeg `5.1.4` + `libx264` + `libx265`). **Do NOT** upload this ZIP publicly or submit it to extension stores unless GNU GPL v2.0 Section 3 Corresponding Source compliance is fulfilled (or replaced by a custom LGPL-2.1 `-c copy` WASM build).
3. **Verify Working Tree, Artifacts & Checksums:**
   - Run `git status --short`, `git log -5 --oneline`, and verify `artifacts/SHA256SUMS.txt` against `pageforge-extension.zip` and `pageforge-source.zip`.
   - Confirm no `.env`, credential files, personal profiles, or Playwright test scratch artifacts are staged.
4. **Publish Safely to Approved Repository Only:**

```powershell
git remote -v   # Confirm empty or matches approved destination
git remote add origin "<APPROVED-REPO-URL>"
git push -u origin main
```

5. **CI & Security Settings on GitHub:**
   - Enable GitHub Actions (`Check extension` workflow in `.github/workflows/ci.yml`). Only display live CI status badges after an actual hosted workflow run succeeds.
   - Enable private vulnerability reporting in repository security settings if desired.
