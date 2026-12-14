# Chrome Web Store Submission Listing — PageForge v0.5.0

Use package: `pageforge-chrome-v0.5.0.zip` (GPL-free store package — omits `ffmpeg/` WASM binary and `'wasm-unsafe-eval'` from CSP; MIT third-party runtime notices preserved while original PageForge code remains All Rights Reserved under `LICENSE`).

---

## 1. Store Listing Tab

- **Item name:** `PageForge`
- **Short description (127 chars, max 132):**
  `Privacy-first MV3 toolkit: resumable segmented downloads, opt-in ad/tracker blocker, page editor, userscripts, and power tools.`
- **Category:** `Productivity`
- **Language:** `English`

### Detailed description (paste into Chrome Web Store)

```text
PageForge is a local-first Chrome Manifest V3 browser toolkit focused on reliable downloads, page customization, and privacy power tools — with zero telemetry, zero user accounts, and zero remote code execution.

KEY CAPABILITIES

1. Resumable Segmented Download Manager
- Multi-connection HTTP Range downloads (1–16 connections per transfer) with ETag/Last-Modified validation
- On-device Origin Private File System (OPFS) chunk staging and durable IndexedDB checkpoint recovery across browser restarts
- Per-host concurrency limits, bandwidth throttling, streaming SHA-256 verification, queue scheduling, and batch URL pattern expansion
- Conservative optional browser download interception: Chrome's native download is never cancelled until PageForge's replacement finishes and verifies

2. Local Network & Cosmetic Blocker (Opt-in)
- Disabled by default; includes starter network and cosmetic rulesets compiled locally
- Bounded safe-subset Adblock Plus filter parser & diagnostics worker, site exception lists, temporary pauses, popup blocking, and Shadow DOM Element Zapper with Undo
- Transparent limitation: starter rulesets do not replace full community lists like EasyList unless you import your own rules

3. No-Code Visual Page Editor
- Point-and-click Shadow DOM element inspector, stable CSS selector generator, and live spacing/color/font/hide tweaks saved per origin
- Automatic SPA reapply, rule enable/disable toggles, Undo, and JSON import/export

4. CSS / JS Snippets & One-Click Page Tools
- Offline CodeMirror 6 + Lezer syntax highlighting and diagnostics
- Strict chrome.userScripts (USER_SCRIPT world) execution with zero eval() fallback
- One-click Reader View, Smart Dark Mode, Zoom controls, Max Reading Width, and Copy / Right-Click restore

5. Media & Stream Inspector
- Opt-in observational media monitor (reads only Content-Type, Content-Length, URL, and tab ID in session memory; never reads cookies or auth headers)
- HLS (.m3u8) & DASH (.mpd) manifest inspector and direct segmented stream downloads
- Strictly refuses DRM-encrypted streams (#EXT-X-KEY != NONE or DASH <ContentProtection>)
- Note: Local FFmpeg WASM container remuxing is intentionally omitted from the public Chrome Web Store ZIP due to @ffmpeg/core GPL-2.0-or-later binary distribution restrictions

6. Isolated Site Modules & Power Tools
- Opt-in helper modules for YouTube, Netflix, JioHotstar, and Spotify with DOM health status indicators
- HTML5 Video controller (0.1x–16x speed, A–B loop, PiP, frame capture), viewport/region/full-page PNG + PDF screenshot export
- Opt-in Tab Session / Duplicate / Memory Suspend manager, Link & Image Markdown extractor, Clipboard URL tracking parameter cleaner, per-site User-Agent rules, and Command Palette (Ctrl+Shift+K)

PRIVACY GUARANTEE
- 100% local execution; no telemetry, analytics, ads, remote scripts, or cloud sync
- Never bypasses authentication, paywalls, or DRM
- All site access requires explicit per-site user grant
```

---

## 2. Privacy Practices Tab (Chrome Web Store Compliance)

- **Single purpose statement:**
  `Provide users with a local-first browser workspace for segmented download management, user-triggered page customization, opt-in network filtering, stream manifest inspection, and tab/screenshot productivity utilities.`

- **Permission justifications (install-time):**
  - **`storage`**: Persist user preferences, download checkpoints, saved CSS/visual edits, blocker exceptions, and session tab snapshots locally (`chrome.storage.local` and `chrome.storage.session`).
  - **`activeTab`**: Inspect, style, zap, screenshot, or control media on the currently active tab strictly when the user clicks PageForge actions or shortcuts.
  - **`scripting`**: Inject self-contained local Shadow DOM content scripts (`blocker-content.js`, `editor-content.js`, `tools-content.js`, `modules-content.js`, `powertools-content.js`, `content.js`) strictly into pages users explicitly choose to customize or analyze.
  - **`offscreen`**: Host the dedicated Web Worker (`offscreen.html`) required by Manifest V3 to hold synchronous OPFS FileSystemSyncAccessHandle writers during high-throughput multi-connection downloads.
  - **`declarativeNetRequest`**: Required by MV3 for the two disabled-by-default static starter filter rulesets (`rules/ads.json`, `rules/trackers.json`) and opt-in dynamic URL cleaner / User-Agent rules enabled only by user action.

- **Optional permission justifications:**
  - **`downloads`, `downloads.open`, `alarms`**: Requested only if the user enables Queue Scheduler or automatic browser-download interception and one-click folder/file opening.
  - **`contextMenus`**: Requested only if the user enables right-click Download / Zap shortcuts.
  - **`webRequest`**: Requested only when the user explicitly toggles the Observational Media Monitor ON; reads response headers (`Content-Type`, `Content-Length`) strictly in memory without reading cookies or credentials.
  - **`contentSettings`**: Requested only for optional per-site popup permission helper.
  - **`tabs`**: Requested only if the user opens and uses the Tab Manager (`tabs` list/dedupe/suspend/restore).
  - **`userScripts`**: Requested only when the user explicitly enables isolated `USER_SCRIPT` JS snippets (requires user's browser User Scripts toggle; zero `eval()` fallback).
  - **`nativeMessaging`**: Requested only if the user explicitly configures the optional local Node.js SHA-256 helper host (`com.pageforge.helper`).
  - **Host permissions (`http://*/*`, `https://*/*` optional)**: No blanket host access is requested on install; each site/download origin uses `chrome.permissions.request` for explicit user approval.

- **Are you using remote code?**
  - **No, I am not using remote code.** (Every script, CodeMirror 6 bundle, Lezer parser, and CSS asset is bundled cleanly inside the ZIP; store CSP omits `'wasm-unsafe-eval'`.)

- **Data usage disclosures:**
  - Collects user data: **No** (no data transmitted off-device to developer or third parties; outbound HTTP requests occur solely to URLs directly input by the user or browsed normally).
  - Certify Limited Use & No Sale / Transfer / Creditworthiness use: **Checked**.
  - Privacy Policy document: `PRIVACY.md` (included in release folder & repo `docs/PRIVACY.md`).

---

## 3. Store Graphic Assets Checklist

Ready inside `release/v0.5.0/store-submission/`:

- Store icon: `icons/icon-128.png` (`128x128` PNG)
- Screenshots (`1280x800`, 24-bit RGB PNG, no transparency):
  1. `screenshots/01-downloads-workspace.png` — Segmented Downloads Workspace
  2. `screenshots/02-blocker-rules.png` — Opt-In Network & Cosmetic Blocker
  3. `screenshots/03-scripts-codemirror.png` — CodeMirror CSS/JS Editor & One-Click Tools
  4. `screenshots/04-media-inspector.png` — Stream Monitor & HLS/DASH Inspector (DRM-safe, honest store FFmpeg notice)
  5. `screenshots/05-power-tools-palette.png` — Power Tools & Command Palette
