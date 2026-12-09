# Phase 1 delivery and manual acceptance

## Built

A loadable MV3 skeleton: minimal manifest, event-driven worker, on-demand isolated
content script with a Shadow DOM panel, React popup/options/downloads shell,
validated local settings, themes, editable never-touch domains, original icons,
strict TypeScript, ESLint/Prettier, Vitest, Playwright fixtures, and CI.

No downloads or traffic interception occurs. No ad blocking, userscript execution,
media detection, or page editing is active. Future work is tracked in `PLAN.md`.

## Run

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
npm run fixtures
```

Load `dist/` using Developer mode → Load unpacked in Chrome or Edge. Visit the
local fixture at `http://127.0.0.1:4179`. A packaged ZIP must be extracted first.
Development UI previews are available with `npm run dev` at `/popup.html`,
`/options.html`, and `/downloads.html`; extension actions are disabled in preview.

## Automated validation

Verified on 2026-12-09 with Node 24.22.3 and npm 11.21.3 on Linux:

| Check                                 | Result                                               |
| ------------------------------------- | ---------------------------------------------------- |
| ESLint + Prettier                     | Passed                                               |
| Strict TypeScript                     | Passed                                               |
| Vite production build                 | Passed; all 9 referenced entry points/assets present |
| Vitest                                | 48 passed across 4 suites                            |
| Playwright UI preview                 | 3 passed using Chromium 158.0.8127.0                 |
| npm audit                             | 0 known vulnerabilities at validation time           |
| Packaged-extension Playwright         | Blocked before tests could run                       |
| Real Chrome / Edge toolbar acceptance | Not run; use checklist below                         |
| Hosted GitHub Actions                 | Configured, not run; repository has no remote        |

The normal Playwright browser download returned HTTP 403 in this environment.
A full Chromium 156.0.8078.129 was then obtained through the configured Debian
package source, but startup failed with `socket() failed: Operation not permitted`
in Chromium's profile-singleton code. No extension assertions executed. The available
lightweight Chromium supports UI previews but does not load extension service workers.
These are environment limitations, not evidence that the extension suite passes.

UI preview command used here: `PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:preview`.
For extension e2e on a normal development machine, use `npm run test:e2e` after
`npx playwright install chromium`. `PAGEFORGE_CHROMIUM_PATH` optionally selects an
installed full Chromium executable. Do not use a headless-shell-only build for
extension tests. Test-only loopback host permission is added to a disposable
extension copy; production has no host grants.

Phase commit title: `feat: scaffold PageForge MV3 extension (phase 1)`.
Run `git log -1 --oneline` in the source archive to see its exact commit ID.
Complete the outstanding browser acceptance checks before Phase 2.

## Manual acceptance checklist (Chrome and Edge separately)

Record browser version, OS, and result for each item. These checks are not claimed
as completed by the automated Chromium suite.

- [ ] **Load:** load `dist/`; confirm name/icon/version 0.1.0 and no extension errors.
      Do not grant all-sites access. Pin PageForge to the toolbar.
- [ ] **Popup:** open the local fixture, click the real toolbar icon, and verify
      “Service worker connected”, the current hostname, and an enabled Open page panel button.
- [ ] **Injection:** click Open page panel, close the popup, and see one panel.
      Reopen/click again; only one panel remains. The fixture's existing content is intact.
- [ ] **Cleanup:** dismiss with the button and with Escape. Navigate/reload and confirm
      the panel does not reappear automatically. Save Settings while a panel is open;
      it should close.
- [ ] **Preferences:** select Dark, save, and reopen popup/options. Repeat Light and
      Follow system. Reload the extension and restart the browser; preferences remain.
- [ ] **Pause:** uncheck Enable page tools and save. Open the toolbar popup; page panel
      action is disabled. Re-enable and save; ordinary pages work again.
- [ ] **Never touch:** add `127.0.0.1`, save, and reopen PageForge on the fixture.
      It must refuse injection. Remove the test entry and save. Defaults include
      `paypal.com`, banking/payment sites, and all their subdomains. Add your own bank.
- [ ] **Validation:** enter `https://example.com/path` in Never-touch domains and save.
      An error should appear; reload and verify the invalid text was not persisted.
- [ ] **Restricted pages:** invoke PageForge on `chrome://extensions` or
      `edge://extensions` and on the Chrome/Edge web store. Injection must remain disabled.
- [ ] **Manager:** open Downloads. Confirm the Phase 2 empty-state notice; no fake queue,
      Download button, or network transfer should appear.
- [ ] **Accessibility:** navigate popup/options with Tab/Shift+Tab; focus outlines are
      visible and each setting is labeled. Check 200% zoom and a narrow options window.
- [ ] **Worker restart:** close worker DevTools, use the browser's service-worker tooling
      to stop the PageForge worker (or let it become inactive), then reopen the popup.
      Messaging should wake it and preferences should remain unchanged.
- [ ] **Network:** inspect the popup/options Network panel after reload. Resources
      should be `chrome-extension://` package assets only. No HTTP(S), telemetry, or
      websocket requests should originate from PageForge. Browser-owned traffic is separate.

## Later-phase tests (not Phase 1 promises)

Phase 2: large local Range download, pause/resume, process restart, changed validator,
server ignoring Range, retry and checksum. Phase 4: local rule fixtures plus a news
site. Phase 6: Wikipedia dark/reader modes. Phase 7: controlled clear and encrypted
HLS/DASH fixtures. Each phase will supply its own commands and manual acceptance list.
