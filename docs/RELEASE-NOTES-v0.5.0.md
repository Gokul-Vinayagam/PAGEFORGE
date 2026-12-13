# PageForge v0.5.0 — Release Notes

PageForge **v0.5.0** completes all five planned development phases of our privacy-first,
local-only Chrome & Microsoft Edge Manifest V3 toolkit. Everything runs locally on your
device with **zero telemetry, zero accounts, zero API keys, and zero remote code**.

## Highlights Across Phases 1–5

- **Resumable Segmented Downloader & OPFS Staging:** 1–16 connections, HEAD/Range probe,
  retry/backoff, bandwidth & per-host concurrency limits, durable IndexedDB checkpoints with
  ETag/Last-Modified validation, streaming SHA-256 (`@noble/hashes`), and folder / browser export
  (verified to 500 MiB).
- **Opt-In Download Queue Integration:** Conservative browser-download handoff preserving the
  original browser download until the candidate completes durable validation; 1–8 queue workers,
  alarms scheduler, session-cookie replay without header storage, and batch pattern preview (max 200).
- **Local Network & Cosmetic Blocker:** Disabled by default (`ads`/`trackers` starter sets);
  bounded safe-subset ABP rule parser & diagnostics worker, site exceptions, temporary pauses,
  popup protection, and Shadow DOM Element Zapper with clean Undo.
- **No-Code Visual Page Editor (5A):** Shadow DOM element picker, stable CSS selector generation,
  broad-match warnings, live style tweaks, IndexedDB per-origin persistence, SPA reapply, Undo,
  and JSON import/export.
- **Userscripts, CSS Editor & One-Click Tools (5B):** Code-split CodeMirror 6 + Lezer CSS/JS
  diagnostics, strict `chrome.userScripts` (`USER_SCRIPT` world) isolation with zero `eval()`,
  smart dark mode, reader view, zoom, copy/right-click restore, and max reading width.
- **Media Detection & Local FFmpeg Copy Remux (5C):** Opt-in observational `webRequest` media
  monitor, HLS/DASH parsing with **explicit DRM/encryption refusal**, and bounded local `-c copy`
  container remuxing via WebAssembly (`@ffmpeg/core`, `256 MiB` / `1,000` segments max).
- **Isolated Site Modules (5D):** Disabled-by-default DOM helpers for YouTube, Netflix,
  JioHotstar, and Spotify with automatic selector-health checks (`healthy` / `outdated`).
- **Power Tools & Command Palette (5E):** `0.1x–16x` HTML5 video controller + A–B loop/PiP/frame
  PNG, viewport/region/full-page PNG + pure-TS `%PDF-1.4` export, opt-in `tabs` session/duplicate/suspend
  manager, link/image Markdown & resolution gallery, clipboard URL cleaner, opt-in DNR rules & UA
  switcher, and `Ctrl+Shift+K` Command Palette.
- **Optional Local Native Helper (5G):** Standalone Node.js Chrome Native Messaging host with
  allowlisted commands (`ping`, `capabilities`, `hashFile`) and HKCU Windows installer scripts.

## Requirements & Known Limits

- **Supported browsers:** Chromium Manifest V3 `>= 120` (tested on Chrome `158` and Edge `159` on Windows 11).
- **Edge shortcut note:** Microsoft Edge maps `Ctrl+Shift+K` to _Duplicate Tab_ by default; assign a custom global hotkey at `edge://extensions/shortcuts` or launch the Command Palette inside PageForge extension pages.
- **No DRM bypass:** Encrypted HLS streams (`#EXT-X-KEY` != `NONE`) and DRM-protected DASH manifests (`<ContentProtection>`) are refused.
- **Third-party licenses & FFmpeg binary note:** Bundled extension ZIPs contain `@ffmpeg/core@0.12.10` (`GPL-2.0-or-later`); see `THIRD-PARTY-NOTICES.txt` and `docs/FFMPEG-LICENSING.md` for Corresponding Source obligations prior to public binary redistribution.
