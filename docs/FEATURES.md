# Feature scope and five-phase status (`v0.5.0`)

The project has **five planned phases**, all implemented locally in `v0.5.0`
(`docs/PHASE-1.md` through `docs/PHASE-5.md`). Each opt-in feature activates only
when enabled by the user and respects `neverTouch` site exclusions and Chrome/Edge
host permission boundaries.

| Area                                     | v0.5.0 implementation and verified limits                                                                                                                                                                                                                                                                   |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation (1)                           | MV3, strict TS/Vite/React, lazy code-split pages, popup/options/workspace shell, Shadow DOM overlays, local settings, CI.                                                                                                                                                                                   |
| Download engine (2)                      | HEAD/Range validation; 1–16 segments; fallback, retry/backoff, pause/resume/cancel; shared speed/host caps; streaming OPFS/IDB; restart validation; SHA-256; folder/browser exports (verified to 500 MiB).                                                                                                  |
| Integration (3)                          | Opt-in filtered handoff using final URL/filename; complete durable candidate before cancellation; context menus; queue/concurrency/retries; alarms; link scan; bounded batch preview (max 200); best-effort session cookies.                                                                                |
| Network & cosmetic blocker (4)           | Opt-in DNR static starter rules (23 rules) + dynamic/session rules; safe-subset ABP imports; allow/block lists; feature exceptions, pause/restore, native match snapshots; Shadow DOM Element Zapper with Undo.                                                                                             |
| Page editor (5A)                         | Visual picker, hide/remove/block-similar/style actions, stable selector generator + broad-match warning, live color/font/width panel, IDB rules, SPA reapply, Undo last/all, broken-selector hints.                                                                                                         |
| Userscripts & CSS editor (5B)            | Code-split CodeMirror 6 + Lezer CSS/JS syntax diagnostics; `.user.js` parser & `chrome.userScripts` `USER_SCRIPT` world (no `eval`/`MAIN` fallback); JSON import/export.                                                                                                                                    |
| One-click tools (5B)                     | Image-preserving dark mode + brightness/contrast filters, text scaling, reader view, sidebar/sticky hide, copy/selection/right-click restore, max width, expand comments/read-more.                                                                                                                         |
| Media & streams (5C)                     | Opt-in `webRequest` media detector (no cookies/auth headers); direct routing to Downloads; HLS/DASH parser with explicit encryption/DRM refusal; bundled `@ffmpeg/core` copy remux capped at 256 MiB / 1,000 segments.                                                                                      |
| Site modules (5D)                        | Isolated YouTube, Netflix, JioHotstar, Spotify adapters (all OFF by default); promo hiding, skip clicks, best-effort ad mute/speed restoration, selector health (`healthy`/`outdated`); zero DRM bypass.                                                                                                    |
| Power tools & Command Palette (5E)       | Video `0.1x–16x` + shortcuts/iframes/PiP/loop/A–B/frame PNG; viewport/crop/full-page PNG + pure-TS `%PDF-1.4` export; `tabs` suspend/duplicates/sessions; link/image Markdown & size filter; URL cleaner, DNR param/HTTPS/UA overrides; `Ctrl+Shift+K` Command Palette (plus Edge shortcut setup guidance). |
| Polish & optional native helper (5F, 5G) | Accessible dark/light responsive UI, 223-package dependency audit + `@ffmpeg/core` GPL-2.0-or-later notice; optional allowlisted Node `native-host` helper with Windows HKCU install/uninstall scripts.                                                                                                     |

All phases retain no telemetry/accounts/API keys/application servers/remote executable
code, least-privilege host requests, never-touch exclusions, no form/password reading,
no credential persistence and honest limits. User-selected filter downloads are explicit;
no automatic remote updates. Userscripts' external-code trust/network policy and
ffmpeg memory limits must be resolved when Phase 5 is actually authorized.

Planning five phases does not prove the remaining scope fits a week or a credit
budget. No usage meter is available to the agent; completion depends on remaining
implementation and real browser evidence, not renumbering.
