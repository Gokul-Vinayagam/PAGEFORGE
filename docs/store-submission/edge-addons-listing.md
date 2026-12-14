# Microsoft Edge Add-ons Submission Listing — PageForge v0.5.0

Use package: `pageforge-edge-v0.5.0.zip` (GPL-free store package — sets `Alt+Shift+K` as Edge's suggested global Command Palette key to avoid colliding with Edge's reserved `Ctrl+Shift+K` Duplicate Tab shortcut; MIT third-party runtime notices preserved while original PageForge code remains All Rights Reserved under `LICENSE`).

---

## 1. Partner Center Listing Details

- **Product name:** `PageForge`
- **Short description (127 chars, max 132):**
  `Privacy-first MV3 toolkit: resumable segmented downloads, opt-in ad/tracker blocker, page editor, userscripts, and power tools.`
- **Category:** `Productivity`
- **Supported Windows / macOS Edge baseline:** Microsoft Edge `120+` (verified on Windows 11 Edge `159`)
- **Edge-specific keyboard shortcut note:**
  - Global Command Palette shortcut in `pageforge-edge-v0.5.0.zip`: `Alt+Shift+K` (assignable or customizable at `edge://extensions/shortcuts`).
  - Inside PageForge workspace pages (`downloads.html`, `blocker.html`, `editor.html`, `scripts.html`, `media.html`, `tools.html`, `options.html`), `Ctrl+Shift+K` or clicking the **Palette** header control also open the Command Palette directly.

### Description

Same honest feature summary and privacy commitments as Chrome Web Store listing (`chrome-web-store-listing.md`), substituting `Microsoft Edge` where browser UI paths differ (`edge://extensions`, `edge://extensions/shortcuts`).

---

## 2. Notes for Microsoft Edge Add-ons Reviewers

```text
Thank you for reviewing PageForge v0.5.0.

Testing instructions for reviewers:
1. Installation requires zero accounts, zero API keys, and zero external servers.
2. On install, only minimal MV3 permissions (storage, activeTab, scripting, offscreen, declarativeNetRequest) are active; no website host permissions are granted until a user explicitly interacts with a feature for a site.
3. Click the PageForge toolbar icon to open Popup -> Workspace pages (Downloads, Blocker, Visual Editor, Scripts & One-Click, Media Inspector, Power Tools, Settings).
4. Blocker starter rulesets (ads, trackers) and Site Modules (YouTube, Netflix, JioHotstar, Spotify) default strictly OFF.
5. Media Inspector refuses DRM/encrypted streams cleanly and omits FFmpeg WASM binaries in this GPL-free store package to satisfy open-source binary distribution compliance.
6. Command Palette opens with Alt+Shift+K on Edge (avoiding Edge's Ctrl+Shift+K Duplicate Tab binding) or via the Palette button in the sidebar.
7. All code is bundled offline locally inside the ZIP with zero remote code and zero telemetry.
```

---

## 3. Permissions & Store Graphics

- Permissions declarations & Data Use answers: identical to Chrome Web Store (`chrome-web-store-listing.md` Section 2).
- `128x128` icon and `1280x800` screenshots in `store-submission/screenshots/` meet Microsoft Partner Center specifications (`1280x800` 24-bit PNG).
