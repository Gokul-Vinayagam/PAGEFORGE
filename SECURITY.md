# Security policy

PageForge **v0.5.0** is a local-first Chrome/Edge Manifest V3 release candidate across all
five planned phases. See [the security architecture boundary matrix](docs/SECURITY-ARCHITECTURE.md)
for enforced controls and known limits.

## Reporting a vulnerability

No public vulnerability contact or GitHub security advisory channel is active until the
owner publishes the repository. Until then, report security issues privately in your direct
project session rather than posting exploit details or private data publicly. After GitHub
publication, use GitHub private vulnerability reporting if enabled by the maintainer.

Include the commit/version, affected workspace or API, expected vs. observed behavior, and
a minimal local-fixture reproduction. Redact private URLs, tokens, cookies, credentials,
and normal browser profile paths.

## Core security invariants

1. **Original-download preservation:** Never pause or cancel a browser download before a
   validated candidate finishes durable OPFS staging and validation.
2. **Host & `neverTouch` isolation:** Explicit host permissions and user-configured
   `neverTouch` exclusions are enforced before queued downloads, interception, cosmetics,
   Page Editor rules, userscripts, or site modules activate.
3. **Code execution boundaries:** No `'unsafe-eval'`, no remote code, and no `MAIN`-world
   userscript fallback. User JS runs strictly in Chrome's `USER_SCRIPT` world via
   `chrome.userScripts`. WebAssembly FFmpeg runs locally under `'wasm-unsafe-eval'` inside
   an isolated worker bounded at `256 MiB` / `1,000` segments.
4. **No credential persistence or DRM bypass:** Cookies and auth headers are never read
   or saved; encrypted HLS (`METHOD != NONE`) and DRM DASH (`<ContentProtection>`) streams
   are explicitly refused.
5. **Native helper boundary (`native-host/`):** Optional `nativeMessaging` host enforces
   1 MiB framing limits and accepts only allowlisted actions (`ping`, `capabilities`,
   `hashFile`) with zero shell or `eval` execution.
