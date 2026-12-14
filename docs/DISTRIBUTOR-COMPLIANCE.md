# Licensing, Third-Party Notices & Distribution Compliance (`v0.5.0`)

This document explains how PageForge v0.5.0 handles third-party dependencies and **GNU GPL v2.0+** compliance for public distribution. This note records factual build and licensing boundaries — it is not formal legal counsel and does not claim unresolved GPL/LGPL binary obligations are resolved for excluded FFmpeg builds.

---

## 1. Public Store-Safe Packages (`pageforge-chrome-v0.5.0.zip`, `pageforge-edge-v0.5.0.zip`)

These ZIP packages in `release/v0.5.0/` are built specifically for **safe public distribution** (Chrome Web Store, Microsoft Edge Add-ons, and ordinary end users):

- **Excluded Restricted Binary:** `@ffmpeg/core@0.12.10` (`ffmpeg/ffmpeg-core.js` and `ffmpeg/ffmpeg-core.wasm`) is **not bundled**.
- **Clean Manifest CSP:** `'wasm-unsafe-eval'` is omitted from `content_security_policy.extension_pages`.
- **Included Third-Party Dependencies:** Only MIT-licensed JavaScript libraries bundled into the extension (`React`, `ReactDOM`, `CodeMirror 6`, `Lezer`, `@noble/hashes`, and transitive MIT dependencies). Original PageForge source code and branding remain Copyright © 2026 Gokul-Vinayagam. All Rights Reserved under `LICENSE`. Full third-party notices are included inside each ZIP in `THIRD-PARTY-NOTICES.txt`.
- **Affected Feature (`media.html`):**
  - **Disabled:** `Remux locally (FFmpeg WASM)` is disabled cleanly with an on-screen status explanation (`ffmpeg-status.json` -> `{"bundled":false}`).
  - **Still Working:** Observational Media Monitor (`webRequest`), HLS (`.m3u8`) and DASH (`.mpd`) manifest parsing, variant inspection, explicit DRM/encryption refusal, direct segmented downloads into the Download Manager, and every feature from Phases 1–5 (Downloads, Blocker, Visual Page Editor, CodeMirror/Userscripts, One-Click Tools, Site Modules, Video/Screenshot/PDF/Tab/Clipboard Power Tools, Optional Native Helper).

---

## 2. Full Local Build Including FFmpeg WASM (Developer / Self-Build Only)

Building directly from the PageForge Git repository (`npm run build` / `npm run package`) creates `dist/` and `artifacts/pageforge-extension.zip`, which copy `node_modules/@ffmpeg/core@0.12.10/dist/esm/ffmpeg-core.wasm` (`32,232,419` bytes) and `ffmpeg-core.js` (`111,804` bytes).

- **Verified Binary License (`@ffmpeg/core@0.12.10`):** Compiled with `--enable-gpl`, `libx264`, `libx265`, and FFmpeg `5.1.4` under **GNU GPL v2.0 or later** (`GPL-2.0-or-later`).
- **Remaining Obligation (Unresolved for Public Redistribution of FFmpeg Binary):** Under GNU GPL v2.0 Section 3, publicly distributing compiled `@ffmpeg/core` binaries requires accompanying or offering complete machine-readable **Corresponding Source** (including FFmpeg `5.1.4`, `x264`, `x265`, and build scripts for that exact binary).
- **Safe Rule:** Do **not** publish `artifacts/pageforge-extension.zip` to Chrome Web Store, Edge Add-ons, or public download mirrors unless Corresponding Source obligations are explicitly fulfilled (or replaced with a compliant LGPL-2.1-only `--disable-gpl --disable-encoders` `-c copy` WASM build + LGPL source archive).
