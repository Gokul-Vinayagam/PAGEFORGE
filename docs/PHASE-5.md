# Phase 5 — Local Feature Completion (`v0.5.0`)

Phase 5 implements the fifth and final planned roadmap phase while preserving the Phase 1–4 architecture, minimal install permissions, local-first privacy invariants, and explicit human control boundaries.

## Implemented sub-phases

- **5A — No-code Page Editor (`src/editor/`, `src/background/editor.ts`, `editor.html`, `src/ui/editor.tsx`)**
  - Gesture-activated Shadow DOM element picker (`editor-content.js`), deterministic stable CSS selector generator (`selector.ts`), broad-match confirmation warnings, and reversible hide / remove / block-similar / custom CSS styles.
  - Persistent per-origin edits in IndexedDB (`pageforge-editor-v1`) with SPA `MutationObserver` re-application, Undo last/all restoration, broken-selector diagnostics, and schema-validated JSON import/export (`validate.ts`).

- **5B — Userscripts, CSS Editor & One-Click Tools (`src/userscripts/`, `src/oneclick/`, `src/background/scripts.ts`, `scripts.html`, `src/ui/scripts.tsx`)**
  - Code-split CodeMirror 6 workspace (`scripts.html` chunk only) with Lezer CSS and JavaScript live lint diagnostics (`src/ui/code-editor.tsx`).
  - Userscript `.user.js` metadata parser (`@name`, `@match`, `@include`, `@run-at`) enforcing explicit per-origin permissions and trust warnings before installation.
  - **Strict `USER_SCRIPT` isolation:** user JavaScript runs exclusively via Chrome MV3 `chrome.userScripts` (`USER_SCRIPT` world) with zero `eval()` or `MAIN` world fallback; clear guidance links when Chromium requires enabling Developer Mode / `Allow User Scripts`.
  - Reversible One-Click page tools (`tools-content.js`): image-preserving smart dark mode with brightness/contrast filters, text scaling, reader view, sidebar/sticky element toggle, selection/right-click/copy restoration, max reading width, and visible comment/read-more expansion.

- **5C — Observational Media & Local FFmpeg Remux (`src/media/`, `src/background/media.ts`, `media.html`, `src/ui/media.tsx`)**
  - Opt-in observational `webRequest` media detector (requires `webRequest` grant, OFF by default) storing only URL, MIME, Content-Length, and tab ID in ephemeral `chrome.storage.session` — never cookies or auth headers.
  - Direct MP4/WebM/MP3 download routing into the Phase 2 segmented OPFS engine via `enqueueToolDownload`.
  - Pure TypeScript HLS (`.m3u8` master/media, byte ranges, `#EXT-X-MAP`) and DASH (`.mpd` `<SegmentTemplate>`, `<SegmentTimeline>`, `<SegmentList>`) manifest parser with explicit **encryption/DRM refusal** (`#EXT-X-KEY` != `NONE`, `#EXT-X-SESSION-KEY`, DASH `<ContentProtection>`, Widevine UUID).
  - Bounded local container copy remux (`src/media/remux-worker.ts`, `-c copy`, no re-encoding) using bundled `@ffmpeg/core@0.12.10` WASM in a dedicated MV3 worker (`'wasm-unsafe-eval'` CSP only, strictly no `'unsafe-eval'`), capped at **256 MiB** aggregate memory and **1,000 segments** with clean cancellation.

- **5D — Isolated Site Modules (`src/modules/`, `src/background/modules.ts`)**
  - Independent DOM convenience adapters for YouTube, Netflix, JioHotstar, and Spotify — **all OFF by default** (`defaultSiteModules()`).
  - Requires explicit host permission and respects `neverTouch` exclusions. Performs only cosmetic promo hiding, visible skip-button clicks, best-effort ad-slot mute with original mute/speed restoration, and selector health reporting (`healthy` vs `outdated` when markup changes). No DRM, stream decryption, or paywall bypass.

- **5E — Power Tools & Command Palette (`src/powertools/`, `src/background/powertools.ts`, `tools.html`, `src/ui/tools.tsx`, `src/ui/command-palette.tsx`)**
  - HTML5 `<video>` controller (`0.1x–16x`, keyboard `[`/`]`/`\`, per-site speed persistence, `allFrames` iframe support, loop, Picture-in-Picture, A–B segment loop, and canvas PNG frame capture with honest CORS reporting).
  - Viewport, interactive Shadow DOM marquee crop, and full-page scroll-stitched PNG screenshots (Popup `activeTab` capture, `getDisplayMedia` browser share capture, or granted origin capture), plus zero-dependency pure-TypeScript `%PDF-1.4` JPEG-XObject PDF exporter (`src/powertools/pdf.ts`).
  - Opt-in `tabs` Tab Manager: suspend inactive tabs (`chrome.tabs.discard`), close duplicate URLs, save and restore local window sessions in IndexedDB (`pageforge-powertools-v1`).
  - Link & Image Extractor, Markdown export, resolution-filtered Image Gallery (`minWidth x minHeight`), bulk image queueing, clipboard/text tracking-parameter cleaner (`utm_*`, `fbclid`, `gclid`, etc.), opt-in DNR tracking/HTTPS rules (dynamic IDs `>= 200_000`, isolated from Blocker rule IDs), and per-site User-Agent DNR `modifyHeaders`.
  - Accessible Shadow DOM + React Command Palette (`Ctrl+Shift+K` and UI button). **Edge compatibility note:** Microsoft Edge reserves `Ctrl+Shift+K` for Duplicate Tab by default; assign a custom global shortcut at `edge://extensions/shortcuts` or launch from the PageForge UI.

- **5F & 5G — Polish, Licensing, Packaging & Optional Native Helper (`native-host/`)**
  - Code-split lazy React UI chunks (`React.lazy` for CodeMirror, Media, Tools), mobile dark-mode responsive checks, complete third-party dependency audit across 223 packages (`docs/dependency-licenses.json`, `public/THIRD-PARTY-NOTICES.txt`), and honest GPL-2.0-or-later notice for bundled `@ffmpeg/core`.
  - Strictly optional Node.js Chrome Native Messaging helper (`native-host/host.mjs`) using 32-bit length-prefixed framing with an allowlist (`ping`, `capabilities`, `hashFile`), zero shell/eval execution, and HKCU Windows PowerShell install/uninstall scripts (`install-windows.ps1`, `uninstall-windows.ps1`).
