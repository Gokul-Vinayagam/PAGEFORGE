# Installing PageForge v0.5.0 (User Guide)

PageForge works completely inside Google Chrome or Microsoft Edge on your computer. You do **not** need Node.js, Git, source code, or any terminal commands.

---

## Option A — Recommended One-Click Store Install (Once Store Listings Are Published)

Because Google Chrome and Microsoft Edge block unsigned `.zip` / `.crx` files from installing automatically outside official stores for security:

1. **Google Chrome:** Click **Add to Chrome** on PageForge's Chrome Web Store listing (`pageforge-chrome-v0.5.0.zip` is the store-ready package).
2. **Microsoft Edge:** Click **Get** on PageForge's Microsoft Edge Add-ons listing (`pageforge-edge-v0.5.0.zip` is the store-ready package).

No Developer Mode or manual file extraction is needed once published to the stores.

---

## Option B — Direct Offline Install from This Release Package (Today, Zero Dev Tools)

If you want to install PageForge right now without waiting for store review:

### Step 1: Download and extract the ZIP once (keep the folder!)

- **Download directly from the live PageForge website:** **[https://pageforge-extension.web.app](https://pageforge-extension.web.app)** (click **Download for Chrome** or **Download for Edge** for automatic download).
- **Or download directly from GitHub (`downloads/`):**
  - **For Google Chrome:** [`downloads/pageforge-chrome-v0.5.0.zip`](../downloads/pageforge-chrome-v0.5.0.zip)
  - **For Microsoft Edge:** [`downloads/pageforge-edge-v0.5.0.zip`](../downloads/pageforge-edge-v0.5.0.zip)
- Right-click the downloaded `.zip` file and choose **Extract All...** into a permanent folder (for example, `Documents\PageForge-Chrome` or `Documents\PageForge-Edge`).

> **Important:** Keep that extracted folder on your PC (do not delete it while using PageForge).

### Step 2: Load PageForge in your browser

**In Google Chrome:**

1. Type `chrome://extensions` in the address bar and press **Enter**.
2. Turn **Developer mode** ON using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the folder you extracted in Step 1 (the folder containing `manifest.json`).
5. Click the puzzle-piece Extensions button near the top right and pin **PageForge** to your toolbar.

**In Microsoft Edge:**

1. Type `edge://extensions` in the address bar and press **Enter**.
2. Turn **Developer mode** ON on the left sidebar (or top-right depending on window width).
3. Click **Load unpacked**.
4. Select the folder you extracted in Step 1 (the folder containing `manifest.json`).
5. Click the Extensions toolbar button and choose **Show in toolbar** for **PageForge**.

---

## What Works in This Package & Important Notes

- **Included and Ready:**
  - Segmented Downloads Manager (1–16 connections, pause/resume across restarts, SHA-256 check, scheduler, queue)
  - Opt-in Ad & Tracker Blocker + Shadow DOM Element Zapper
  - No-Code Visual Page Editor
  - CSS/JS Editor & One-Click Tools (Dark Mode, Reader View, Zoom, Copy Restore)
  - Media Monitor + HLS/DASH Manifest Inspector + Direct Segmented Downloads + DRM Refusal
  - Isolated Site Modules (YouTube, Netflix, JioHotstar, Spotify — all OFF until enabled)
  - Power Tools (HTML5 Video speed `0.1x–16x`, Screenshots + PDF export, Tabs manager, Link/Image gallery, Clipboard URL cleaner, User-Agent rules, Command Palette)
- **Why Local FFmpeg Remuxing Is Disabled Here:**
  - In-browser `Remux locally (FFmpeg WASM)` requires `@ffmpeg/core`, which is licensed under **GNU GPL v2.0+**. To avoid distributing restricted GPL binaries without full corresponding source code, the public `pageforge-chrome-v0.5.0.zip` and `pageforge-edge-v0.5.0.zip` packages omit the 32.2 MiB FFmpeg binary cleanly. Stream inspection, Media Monitor, DRM refusal, and direct downloads continue to work with zero errors.
  - See `LICENSING-AND-COMPLIANCE.md` for details.
- **Permissions:** PageForge never accesses websites automatically on install. Your browser asks for permission only when you download from a site or enable a page tool there.
- **Command Palette Shortcut:** `Ctrl+Shift+K` on Chrome, `Alt+Shift+K` on Microsoft Edge (customizable at `chrome://extensions/shortcuts` or `edge://extensions/shortcuts`).
