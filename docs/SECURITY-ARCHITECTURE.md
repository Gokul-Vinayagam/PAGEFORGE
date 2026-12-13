# Architecture and security boundaries

The [README architecture diagram](../README.md#architecture-and-persistence) and
[permission table](../README.md#permissions-and-privacy) describe the implementation.
This document records review boundaries; it is not an independent security audit.

| Boundary                     | Enforcement in the current design                                                                                                        | Evidence / remaining limit                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| UI → service worker          | Trusted extension sender/page checks, typed parsed commands and host/never-touch authorization                                           | Unit/contract tests; native messaging/lifecycle acceptance pending                    |
| Browser download → candidate | Original is never paused; eligible same-session anonymous candidate must complete validated durable staging before cancellation          | Handoff and finalization regressions; actual event races still need P3-16–18          |
| Worker → disk                | Sync OPFS in dedicated worker, single-engine Web Lock, flush before IDB checkpoint, validators/hash                                      | Worker/OPFS/500 MiB tests; browser crash, eviction and OS output checks remain manual |
| Queue → network              | Durable queue/retry/stop policy and fresh host authorization; private URLs cannot auto-resume after worker loss                          | Source/tests; native alarms and permission removal require browser verification       |
| Remote list → rules          | Explicit fetch, omit credentials/referrer, reject redirects/tokens/HTML/oversize; safe ABP subset validation and quotas before install   | Parser/install tests; actual shared native quota failure remains unverified           |
| DNR update → browser         | Separate rule classes, safety precedence, rollback on failure; opt-in global protection                                                  | Mocked API failure coverage; real DNR reconciliation pending                          |
| Cosmetics → page             | Selected hosts, protected elements, reversible owned styles, work limits, debounced observer cleanup                                     | Real DOM fixtures; no proof all website login/payment controls are recognizable       |
| Zapper → permanent rule      | Stable selectors, match preview, bounded save, explicit undo                                                                             | DOM tests; real toolbar/host grants/persistence pending                               |
| Page Editor → target origin  | Explicit per-origin permission check, CSS selector validation, `neverTouch` guard, Undo/restore                                          | Verified in `tests/editor/editor.test.ts` and `tests/e2e/phase5-editor-tools.spec.ts` |
| Userscripts → browser        | Strictly `chrome.userScripts` (`USER_SCRIPT` world); zero `eval()` or `MAIN` fallback; explicit grant + trust notice                     | Requires Chrome Developer Mode / `Allow User Scripts` toggle when run by user         |
| Media → worker / storage     | Observational metadata (`Content-Type`, `Content-Length`) only; explicit DRM/encryption refusal; 256 MiB / 1000 segment FFmpeg cap       | Tested in `tests/media/media.test.ts` and `tests/e2e/phase5-media-tools.spec.ts`      |
| Site Modules → page          | All 4 adapters OFF by default; host permission + `neverTouch` gating; cosmetic/skip/mute only                                            | Selector layout drift flagged as `outdated` in DOM fixture tests                      |
| Power Tools → DNR / tabs     | DNR rules scoped `>= 200_000` (no Blocker rule collisions), localhost/neverTouch excluded; opt-in `tabs`; `captureVisibleTab` / Web APIs | Extension E2E verified; global shortcut in Edge requires user assignment              |
| Native Helper → OS host      | Opt-in `nativeMessaging`, 1 MiB message frame limit, allowlisted `ping`/`capabilities`/`hashFile` only, zero shell/eval                  | Unit protocol tests; HKCU helper install remains optional on user's machine           |

Production code ships locally. There is no remote JavaScript, telemetry, account
backend or background filter updater. Source/download URLs are not browsing-history
logs. Explicitly remembered public URLs and filenames/hash/staging metadata are local
persistent data and are not encrypted by PageForge. A user's confirmation that a URL
is public is not infallible secret detection. Legacy Phase 2 URL records need user review.

Optional cookie mode asks the browser to attach cookies to a same-session granted
request; PageForge does not extract or store cookie values or replay arbitrary headers,
POST bodies or CSRF tokens. Requests that cannot be safely reproduced remain browser-owned.
Data already in flight cannot be recalled when permission is removed.

The extension does not protect against a compromised browser/OS, hostile installed
extensions, arbitrary malformed-server semantics beyond validation, or all storage
failures. No DRM, authentication or access-control bypass is implemented. Never test
on normal browser profiles or live payment forms. Report suspected defects privately
as described in [SECURITY.md](../SECURITY.md).
