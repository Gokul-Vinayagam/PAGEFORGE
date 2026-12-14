<p align="center">
  <img src="docs/assets/hero.svg" alt="PageForge — Your browser. Your workspace." width="100%" />
</p>

# PageForge

**A local workspace for the browser.** Manage downloads, shape pages, inspect media,
and keep everyday browser tools in one place. Enable the features you need and
choose the sites they can access.

PageForge is a Chrome and Microsoft Edge Manifest V3 extension built with
TypeScript, React and browser-native storage. No accounts, API keys, telemetry,
application server or remote executable code. Downloads and user-selected resources
still use the network; the work happens on your device.

[Download site](https://pageforge-extension.web.app) · [Single-file ZIPs](downloads/SHA256SUMS.txt) · [Features](docs/FEATURES.md) · [See the interface](#inside-pageforge) ·
[Install locally](#local-installation) · [Privacy](docs/PRIVACY.md) ·
[Architecture](docs/ARCHITECTURE.md) · [Documentation](docs/README.md)

> **v0.5.0 · Public download packages & source.** Original PageForge code and branding
> are **all rights reserved** ([LICENSE](LICENSE)), subject to existing file-specific
> and third-party notices. The ready-to-load browser packages on
> **[pageforge-extension.web.app](https://pageforge-extension.web.app)** and in
> [`downloads/`](downloads/) omit the GPL `@ffmpeg/core` WASM binary; developer builds
> from source (`npm run package`) retain FFmpeg WASM for local-only use. [Read the release gates](docs/RELEASING.md).

## Made for deliberate control

![The six PageForge workspaces](docs/assets/feature-map.svg)

| Workspace              | What you can do                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Downloads**          | Use 1–16 segments, pause and resume, validate recovery, check SHA-256, stage to OPFS and export to a chosen folder. Review batches, manage a durable queue and schedule work. |
| **Privacy protection** | Enable local DNR rules, import a supported ABP subset, set site exceptions, review diagnostics and undo cosmetic hiding. Starter rules and popup control are opt-in.          |
| **Page editing**       | Pick an element, inspect selector matches, preview styles, save per-site edits and undo changes. Use one-click reading and display tools.                                     |
| **Scripts & CSS**      | Edit with bundled CodeMirror and syntax diagnostics. Run explicitly trusted scripts through the browser's `USER_SCRIPT` world.                                                |
| **Media**              | Opt into response detection, route direct files to Downloads and inspect clear HLS/DASH manifests. Bounded local remuxing is implemented; binary distribution remains held.   |
| **Power tools**        | Control HTML5 video, capture pages, manage tabs and local sessions, extract links/images, clean tracking URLs and use the command palette.                                    |

Site helpers are optional, default-off DOM tools. They do not manipulate protected
streams. The optional native helper currently supports `ping`, `capabilities` and
`hashFile`; it is **not** an IDM-speed transfer engine or native FFmpeg integration.

## Inside PageForge

The following images come from the supplied v0.5.0 project. Its capture record
identifies an isolated Chrome profile; they are preserved without changing the UI
or inventing activity. Screenshots illustrate the interface, not complete acceptance.
[Capture provenance and remaining gaps](docs/SCREENSHOTS.md).

### Downloads, with room to inspect the details

![Actual PageForge Downloads workspace, idle state](docs/assets/screenshots/downloads.png)

Add a URL, choose connections and decide whether that URL may persist for restart.
Private URLs default to the current session. Saved bytes and checkpoints stay in
local browser storage until you remove them.

| Media & streams                                                               | Scripts & CSS                                                                                           |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ![Actual media workspace with monitor off](docs/assets/screenshots/media.png) | ![Actual CodeMirror workspace with userscript permission guidance](docs/assets/screenshots/scripts.png) |
| Monitoring begins only when enabled. Encrypted streams are refused.           | Inspect scripts and grant access before enabling them.                                                  |

<details>
<summary>See filter diagnostics and Power Tools</summary>

![Actual blocker rejection of an unsupported redirect rule](docs/assets/screenshots/blocker.png)

Unsupported filter syntax is surfaced rather than silently treated as protection.

![Actual URL cleaner and per-site User-Agent controls](docs/assets/screenshots/tools.png)

Tracking cleanup and network overrides remain separate, opt-in controls.

</details>

[Try the local feature walkthroughs](docs/DEMONSTRATIONS.md): downloads, page editing,
media and power tools. There is no fabricated demo video or unrecorded transfer speed.

## Direct download (Chrome & Edge)

- **Download website (automatic single-ZIP download):** **[https://pageforge-extension.web.app](https://pageforge-extension.web.app)**
- **Single-file browser packages tracked in this repository:**
  - **Chrome (`350,910` B):** [`downloads/pageforge-chrome-v0.5.0.zip`](downloads/pageforge-chrome-v0.5.0.zip) — SHA-256 `0b29d74b178792d91e082a4a58176bc0c356e2484a261dd2028016a65593e52b` (`Ctrl+Shift+K` palette)
  - **Microsoft Edge (`350,910` B):** [`downloads/pageforge-edge-v0.5.0.zip`](downloads/pageforge-edge-v0.5.0.zip) — SHA-256 `19562405bc472216ff80ef298f3e5a3878cbf6ed3ac24394572805c2cb267d0b` (`Alt+Shift+K` palette)
  - **Checksums & non-developer guide:** [`downloads/SHA256SUMS.txt`](downloads/SHA256SUMS.txt) · [User install guide](docs/INSTALL-ORDINARY-USERS.md) · [Website source](website/README.md)

Extract the downloaded ZIP once, open `chrome://extensions` or `edge://extensions`, turn on **Developer mode**, and choose **Load unpacked** (select the extracted folder containing `manifest.json`). These public ZIPs omit `@ffmpeg/core` (`GPL-2.0-or-later`), so `Remux locally (FFmpeg WASM)` is gracefully disabled with an on-screen notice while stream inspection, Media Monitor, DRM refusal, direct downloads, and all Phase 1–5 tools work out of the box.

## Local installation (developers building from source)

These instructions are for the copyright holder and separately authorized evaluators.
They do not grant a public use or redistribution license. Use **Node.js 24 LTS**, npm,
and a disposable desktop Chrome or Edge profile.

```sh
npm ci
npm run build
```

1. Open `chrome://extensions` or `edge://extensions` in the disposable profile.
2. Enable **Developer mode**, choose **Load unpacked**, and select `dist/`.
3. Open PageForge from the toolbar. Grant a host or optional API only for the feature
   you are choosing to use.
4. Start with the local fixtures in the [Windows acceptance guide](docs/WINDOWS-ACCEPTANCE.md).
   Keep ordinary signed-in profiles and personal downloads out of testing.

The build copies GPL-licensed FFmpeg assets into `dist/ffmpeg/`. **Do not upload
`dist/`, a compiled ZIP, or store binaries while the distribution hold remains.**
The source review package excludes those assets and installed dependencies.

### Browser support

Chrome and Edge desktop are the targets. The manifest declares Chrome 120 as its
baseline; this is not a claim that every feature works on every version since 120.
The supplied project records Chrome 158 and Edge 159 checks, with interactive
permission, OS-dialog and acceptance work still distinguished from automated tests.
See [compatibility and evidence](docs/BROWSER-COMPATIBILITY.md) and the
[case-by-case tracker](docs/FINAL-BROWSER-ACCEPTANCE.md).

Firefox, Safari and mobile browsers are not supported. Edge reserves `Ctrl+Shift+K`
for Duplicate Tab, so [`downloads/pageforge-edge-v0.5.0.zip`](downloads/pageforge-edge-v0.5.0.zip)
assigns **`Alt+Shift+K`** globally; developer builds from source can customize or assign
a global shortcut at `edge://extensions/shortcuts`.

## Privacy and security

![PageForge privacy boundaries](docs/assets/privacy.svg)

The installed extension has no PageForge backend, telemetry or automatic filter-list
updates. Download URLs, chosen lists and selected media resources are fetched only
as part of enabled workflows. User-installed scripts are trusted code and may have
their own network behavior; isolation is not a promise that a script is harmless.

**Original downloads remain protected.** Interception keeps the browser transfer
running until a complete candidate is durably staged and validated. Failed,
unsupported, protected or uncertain requests remain browser-owned. That conservative
handoff may duplicate network traffic.

Settings, edits, script text, saved tab sessions and staged files remain local.
Explicitly remembered URLs and saved sessions can contain sensitive information;
PageForge does not encrypt them. Cookie-assisted requests use browser-managed cookies
for an eligible session, without extracting cookie values or replaying arbitrary
authentication headers.

At install, `storage`, `activeTab`, `scripting`, `offscreen` and
`declarativeNetRequest` support local state, gesture-driven tools, workers and the
disabled-by-default starter rulesets. Download, popup, tab, script and native-helper
permissions are optional. Host grants are requested for chosen features and sites.
[Every permission and its purpose](docs/PERMISSIONS.md).

Read the [privacy policy](docs/PRIVACY.md), [security boundaries](docs/SECURITY-ARCHITECTURE.md)
and [responsible disclosure policy](SECURITY.md).

## How it fits together

![PageForge architecture diagram](docs/assets/architecture.svg)

The service worker coordinates permissions, jobs and rules. An offscreen host and
dedicated worker handle streamed OPFS writes; flushed checkpoints are committed to
IndexedDB. Recovery validates the stored representation rather than assuming a
worker stays alive. Media remuxing uses its own bounded local worker.

| Location                                           | Responsibility                                                 |
| -------------------------------------------------- | -------------------------------------------------------------- |
| `src/downloads/`, `src/integration/`               | Transfer engine, recovery, queue and browser handoff           |
| `src/blocker/`                                     | Parser, rules, diagnostics and cosmetic tools                  |
| `src/editor/`, `src/userscripts/`, `src/oneclick/` | Saved edits, trusted scripts and reading tools                 |
| `src/media/`, `src/modules/`, `src/powertools/`    | Media, isolated site helpers and browser utilities             |
| `src/background/`, `src/offscreen/`, `src/ui/`     | Coordination, worker host and React workspaces                 |
| `native-host/`                                     | Optional allowlisted local Node helper                         |
| `tests/`, `docs/`                                  | Fixtures, verification records, guides and presentation assets |

[Persistence and recovery in detail](docs/ARCHITECTURE.md).

## Development and verification

For the owner and authorized contributors, run suites sequentially: fixture ports
and browser processes can conflict. Dependency installation and Playwright setup
require network access.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:engine-browser
npm run test:memory
npm run test:preview
npm run test:e2e
```

Use `PAGEFORGE_CHROMIUM_PATH` for a full extension-capable Chromium executable.
Headless-shell and UI previews do not establish extension acceptance. The exact
PowerShell setup is in [WINDOWS-ACCEPTANCE.md](docs/WINDOWS-ACCEPTANCE.md).

- `npm run dev`: UI preview, without real extension APIs.
- `npm run fixtures` / `npm run fixtures:range`: local fixture servers on 4179 / 4180.
- `npm run benchmark`: local 1/4/8-segment measurements; no general speed claim.
- `npm run package`: creates a **restricted local** extension archive (`artifacts/pageforge-extension.zip` with `@ffmpeg/core`); do not redistribute publicly without GPLv2+ Corresponding Source compliance.
- `npm run release:pack`: creates GPL-free Chrome & Edge packages, checksums, and store submission files under `release/v0.5.0/`.
- `npm run release:verify`: extracts and verifies both store packages in isolated Chrome & Edge profiles.

The supplied baseline reports 185 unit tests, 22 extension E2E tests, 16 worker/DOM
tests and 6 preview tests. These are historical reports, not tests rerun for this
presentation change. [Launch verification](docs/launch/VERIFICATION.md) separates
checks performed here from supplied evidence and missing evidence files. The CI
workflow exists; no hosted run or passing badge is claimed.

## Limits worth knowing

- **No DRM or access-control bypass.** Encrypted HLS and protected DASH are refused.
  Site terms and copyright rules still apply.
- **No universal ad-blocking claim.** The original starter lists contain 23 rules,
  not full EasyList/EasyPrivacy. The parser supports a bounded subset; cosmetics
  can miss elements or affect page layout. Exceptions and undo remain important.
- **More segments do not guarantee more speed.** Servers, storage, connection
  limits and validators constrain transfers. Private session URLs cannot survive
  worker loss; stored data can be evicted. Browser-save fallback is limited to 32 MiB.
- **Media inputs are bounded.** The remux pipeline limits input to 256 MiB and
  1,000 segments; this is not a hard ceiling on total browser or WASM memory usage.
- **Browser capabilities vary.** Scheduling needs a running browser. Folder exports
  need a visible gesture. Cross-origin video frames can block capture, stitched
  screenshots can be imperfect, and site modules break when page markup changes.
- **Source visibility is not confidentiality.** Public GitHub hosting permits viewing
  and forking under its terms. The proprietary notice does not prevent copying in
  practice or revoke existing file-specific grants.

## Rights, dependencies and release status

**Copyright © 2026 Gokul-Vinayagam. All Rights Reserved.** Original PageForge code,
documentation and new branding are covered by [LICENSE](LICENSE), except where
separate notices apply. This is not an open-source license grant.

React, CodeMirror, Lezer, Noble hashes, FFmpeg and other third-party components retain
their own copyrights and licenses. The existing MIT notice on the starter filters
also remains in force. [Third-party inventory and obligations](docs/THIRD-PARTY.md)
link to the preserved notices and lockfile audit.

`@ffmpeg/core@0.12.10` includes GPL components. Corresponding-source obligations and
the compatibility of the combined distribution with the intended proprietary terms
remain unresolved. A source-only archive is not a legal determination that the
integration is separable. See [FFMPEG-LICENSING.md](docs/FFMPEG-LICENSING.md).

[Release notes](docs/RELEASE-NOTES-v0.5.0.md) · [Release gates](docs/RELEASING.md) ·
[Contribution policy](CONTRIBUTING.md) · [Support](SUPPORT.md) · [Changelog](CHANGELOG.md)
