# PageForge v0.5.0

**Local source review candidate · not a published release.**

PageForge brings downloads, privacy controls, page editing, media utilities and
browser productivity tools into a local Chrome/Edge workspace.

## In this version

- Resumable segmented downloads with OPFS staging, recovery validation, SHA-256,
  durable queues, scheduling and conservative browser-download handoff.
- Opt-in network and cosmetic protection, a supported ABP subset, site exceptions,
  diagnostics, temporary pauses and reversible element hiding.
- Saved page edits, visual styles, CodeMirror CSS/JS editing and trusted isolated
  userscripts, plus one-click reading tools.
- Opt-in media observation, clear HLS/DASH parsing and bounded local copy remuxing.
  Encrypted and DRM-protected streams are refused.
- Default-off site DOM helpers, HTML5 video controls, page capture/PDF, tab sessions,
  link and image tools, tracking cleanup and a command palette.
- An optional allowlisted Node helper for capability checks and local file hashing.

## Evidence and compatibility

The uploaded source baseline is `4ad6fefa91b25180ec797cb93d8a2fe89f23b972`.
Its reports describe Chrome 158 / Edge 159 checks and automated test runs. These
historical claims are not new browser verification by the presentation task.
See the unchanged [acceptance tracker](FINAL-BROWSER-ACCEPTANCE.md),
[compatibility record](BROWSER-COMPATIBILITY.md) and current
[presentation verification](launch/VERIFICATION.md).

Windows dialogs, browser permission prompts and other incomplete acceptance cases
remain user actions. Firefox/Safari/mobile are unsupported. Edge may need a custom
global command-palette shortcut.

- Live zero-telemetry download page: **https://pageforge-extension.web.app**
- Direct GPL-free single-file packages in [`downloads/`](../downloads/): `pageforge-chrome-v0.5.0.zip` (`Ctrl+Shift+K` palette) and `pageforge-edge-v0.5.0.zip` (`Alt+Shift+K` palette), omitting the `@ffmpeg/core` binary (`Remux locally (FFmpeg WASM)` is gracefully disabled with an on-screen notice while stream inspection, Media Monitor, DRM refusal, direct downloads, and all Phase 1–5 tools work).

## Rights and distribution

Original code and new branding: **Copyright © 2026 Gokul-Vinayagam. All Rights Reserved.**
File-specific licenses and third-party notices remain intact. No public reuse grant is
inferred from source visibility.

**Developer FFmpeg WASM binary remains withheld:** Full local self-builds (`npm run package` -> `artifacts/pageforge-extension.zip`) bundle `@ffmpeg/core@0.12.10` (`GPL-2.0-or-later`); corresponding-source obligations remain unresolved for public binary redistribution, so the GPL WASM binary is omitted from `downloads/` and `https://pageforge-extension.web.app`. See [the licensing audit](FFMPEG-LICENSING.md) and [release gates](RELEASING.md).
