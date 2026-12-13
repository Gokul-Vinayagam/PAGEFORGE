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
2. **Choose Binary / Store Distribution Path for `@ffmpeg/core@0.12.10` ([FFMPEG-LICENSING.md](FFMPEG-LICENSING.md)):**
   - **Git Source Repo / `pageforge-source.zip`:** Ready to publish cleanly (contains zero binary FFmpeg/WASM assets).
   - **Compiled `pageforge-extension.zip`:** Bundles `dist/ffmpeg/ffmpeg-core.wasm` (`--enable-gpl`, FFmpeg `5.1.4` + `libx264` + `libx265`). Before public binary upload or Chrome/Edge Web Store submission, either:
     - Provide matching Corresponding Source tarball (`ffmpeg.wasm` / FFmpeg `5.1.4` + GPL codec sources) alongside GPLv2+ binary release assets, OR
     - Split/strip `dist/ffmpeg/` from the MIT store build, OR
     - Swap in a custom LGPLv2.1-only `--disable-gpl --disable-encoders` `-c copy` WASM build.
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
