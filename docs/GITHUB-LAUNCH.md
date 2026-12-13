# GitHub Launch Package (`pageforge` `v0.5.0`)

Ready-to-publish metadata and launch assets for Astra after owner authorization:

- **Recommended Repository Name:** `pageforge`
- **Recommended Visibility & Setup:** Private/Public per owner decision; enable GitHub Actions (`Check extension` workflow) and Private Vulnerability Reporting.
- **Recommended Short Description (<= 160 chars):**
  `Local-first Chrome/Edge MV3 toolkit: resumable segmented downloads, opt-in blocker, page/userscript editor, local FFmpeg remuxing, and power tools.`
- **Suggested GitHub Topics:**
  `chrome-extension`, `edge-extension`, `manifest-v3`, `typescript`, `react`, `privacy-first`, `download-manager`, `ffmpeg-wasm`, `codemirror`, `declarative-net-request`
- **Badges Policy:** Do **not** embed live CI status badges, license badges, or store links in `README.md` until the repository is pushed, the first `Check extension` GitHub Actions run passes, and final license adoption (`MIT` + `@ffmpeg/core` binary strategy) is approved.
- **Release Tag Candidate:** `v0.5.0` (do NOT create or push until approved)
- **Release Notes Source:** [RELEASE-NOTES-v0.5.0.md](RELEASE-NOTES-v0.5.0.md)
- **Release Assets Checklist:**
  1. Source archive: `artifacts/pageforge-source.zip` (complete Git repo + commit history, no binary WASM blobs)
  2. Public Chrome & Edge store-safe ZIPs (`npm run release:pack`): `release/v0.5.0/pageforge-chrome-v0.5.0.zip`, `release/v0.5.0/pageforge-edge-v0.5.0.zip`, `release/v0.5.0/SHA256SUMS.txt` (GPL-free; `Remux locally (FFmpeg WASM)` cleanly disabled)
  3. Full local extension ZIP (`npm run package`): `artifacts/pageforge-extension.zip` (for local developer use only unless GNU GPL v2.0 Corresponding Source compliance is satisfied per `docs/FFMPEG-LICENSING.md`)
