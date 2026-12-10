# Phase 4 — Ad and tracker blocker

Implementation started 2026-12-10. Phase 4 only. Phase 3 baseline is commit
`596c26d`; its manual acceptance remains unverified, not silently ticked. The user's
explicit Phase 4 instruction authorizes proceeding. Earlier delivery reports stay
historical. Download engine, queue and offscreen source files were preserved unchanged.

## Inspection and baseline

Reviewed PLAN, README (including the supplied current copy), Phase 1–3 reports,
manifest/build/test configuration and existing source modules. Architecture:
service-worker authorization → durable queue → offscreen dedicated OPFS worker;
React pages share settings/theme; page tools are isolated-world/Shadow DOM.
Blocker modules use a separate IndexedDB database and message namespace.

Baseline run before implementation:

- `npm run check`: passed, 113 tests / 18 files, lint, formatting, TypeScript, build.
- `PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:engine-browser`: 5 passed,
  including 500 MiB, cookies, queue, abrupt recovery and changed ETag.
- `PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:preview`: 4 passed.
- Full Chromium `npm run test:e2e -- --max-failures=1`: blocked at profile startup
  (`socket() failed: Operation not permitted`); no extension assertions passed.

## Implementation plan

- [x] Strict, bounded ABP subset parser; explicit unsupported-line diagnostics;
      packaged parser worker; original, attributed starter lists compiled at build.
- [x] Atomic dynamic rule updates, static toggles, independent session pause rules;
      quota preflight, deterministic precedence, never-touch and extension-initiator
      exceptions to preserve downloads; configuration import/export validation.
- [x] Optional DNR permission at activation; cosmetic host grants only by explicit
      user choice; no automatic list downloads or updater alarms.
- [x] Separate blocker broker/storage; user-selected list fetch with byte/time caps,
      no credentials/referrer/redirects; preview before activation; version/hash metadata.
- [x] Isolated cosmetic controller, bounded/debounced mutation work, reversible hide,
      form/essential-container guards, SPA lifecycle and cleanup; opt-in consent rules.
- [x] Shadow DOM zapper: stable selector, match-count preview, hide once/permanent/
      similar, cancel/undo; no style editor, arbitrary CSS or JavaScript execution.
- [x] Native browser popup settings, separately opt-in; per-site controls, temporary
      pause and restoration; diagnostics and visible compatibility warnings.
- [x] Responsive blocker dashboard, popup actions and manager navigation; existing
      design/theme; no invented global counters or browsing-history database.
- [x] Local parser/policy/quota/import tests, real DOM/zapper/SPA/performance fixtures,
      packaged DNR tests and all requested download regressions.
- [x] Final results, manual Chrome and Edge checklists, limitations, commit/packages.

## Browser constraints chosen explicitly

DNR match inspection supplies rule IDs/timestamps, not request URLs, under activeTab.
Use a user-requested current-tab snapshot and browser-maintained action-count badge;
do not collect browsing history or claim a lifetime blocked total. Do not request
unpacked-only debug feedback permission. Recent matches will identify filter rules,
not retain visited/request URLs.

Popup protection uses optional native contentSettings, not main-world patching of
window.open. It cannot identify every unwanted popup or distinguish all login flows;
it defaults off. No universal broken-page or malicious-domain detection is promised.
Compatibility guards and explicit exceptions provide recovery, not such detection.

Only supported declarative filter data is accepted. No scriptlets, procedural CSS,
remote code, arbitrary redirects/header edits, eval, userscripts, site modules or DRM
handling. A small packaged starter set is not the complete EasyList/EasyPrivacy corpus.
Selected external lists need previewed unsupported-rule and quota diagnostics.

## Features delivered and architecture decisions

The implementation is additive: `src/downloads/`, `src/integration/` and
`src/offscreen/` have no Phase 4 source changes. The blocker has a separate broker,
message namespace and IndexedDB database. It shares existing themes, never-touch
policy, optional host grants and alarms; it never starts the download worker.

- **Network:** native DNR, two build-time original MIT starter sets (12 ad, 11
  analytics/tracking/pixel rules), toggles per set/list, custom domain/resource-type
  conditions, allow/block lists, per-site exceptions, optional third-party constraints.
  Malicious redirect hosts can be explicitly blocked using the same domain rules;
  no bundled live threat intelligence, classification or security effectiveness claim.
- **Rules:** parser worker in the visible dashboard, bounded revalidation at the
  broker, rejected-line diagnostics, manual URL fetch/paste, preview/staging, per-list
  revisions/timestamps/SHA-256, search and enable/disable. No automatic downloads.
- **Cosmetics:** ad/sponsored attributes and conservative ad-container selectors;
  separately enabled newsletter/promotional/floating/consent overlays. Fixed/sticky
  overlay hiding can restore locked scrolling unless a live dialog is detected.
  Hiding does not consent to cookies or bypass access controls.
- **Zapper:** isolated-world mouse highlight, Shadow DOM controls, stable ID/role/
  aria/data/class selector, exact live match count, preview, one-time/permanent/similar
  hiding, Escape/Close and undo. No arbitrary style editor or JS editor was added.
- **Compatibility:** always-higher-priority never-touch/store/domain exceptions,
  guarded forms/editable controls/main containers, five-minute troubleshooting pause,
  feature-specific site exceptions, unmatched-selector and work-cap diagnostics, direct
  conflicting-condition warnings. These checks cannot establish that a login flow works.
- **Popup protection:** optional native browser policy on exact user-listed hosts,
  off by default. Exceptions skip our override and reveal native browser policy.
  No global override that forces Allow on banking sites; no window.open patching.
- **Dashboard:** global/feature switches, rules and list manager, host controls,
  native count badge, requested rule-match snapshots, configuration import/export/reset,
  light/dark/system theme and responsive layout. Popup and Downloads sidebar link to it.

```mermaid
flowchart TD
  UI["Blocker dashboard"] --> Parser["Local parser worker"]
  UI --> Broker["Blocker broker"]
  Broker --> DB["Separate blocker IndexedDB"]
  Broker --> DNR["Static / dynamic / session rules"]
  Broker --> Page["Isolated page controller"]
  Page --> DOM["Reversible hiding + Shadow DOM zapper"]
  Broker --> Native["Native popup policy + alarms"]
```

Chrome applies each DNR rule-class update atomically, not all classes together. The
installer checks quotas first, disables static sets while installing exceptions,
then enables chosen sets. Failure restores prior dynamic/session/static rules;
coordinator failures also restore configuration and page registration. On worker
wake persisted configuration is reconciled. There can be brief under-blocking
between steps or after a crash; no uninterrupted atomic transaction is claimed.

Priority: extension-origin requests 200000; session pauses 150000; never-touch/site
exceptions 100000; explicit domain blocklist 30; ABP allow rules 20; list blocks 10.
An explicit blocklist can override an ordinary ABP exception; never-touch/allowlist
still wins. Exceptions cover matching initiators and destinations, plus main-frame
allowAllRequests for subsequent child requests. Reload already-open pages when
changing protection: existing cross-origin frames and requests cannot be retroactively
reconstructed. PageForge-initiated transfers/list fetches are deliberately exempt.

## Supported filter subset and limits

| Input                                                                                                                     | Support                                                                           |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `!` comments, `[Adblock Plus 2.0]`, blank lines                                                                           | Ignored and counted                                                               |
| `                                                                                                                         |                                                                                   | ads.example^`, `      |                         | ads.example/path*` | Specific anchored host filters |
| `@@                                                                                                                       |                                                                                   | ads.example/allowed*` | Network allow exception |
| `$script,image,stylesheet,xmlhttprequest,subdocument,font,media,ping,websocket,other,document`                            | Resource mapping; negated types supported; default excludes main-frame navigation |
| `$third-party`, `$~third-party`, `$domain=a.example\|~b.example`, `$match-case`                                           | Tested party/domain/case constraints; duplicate party/domain constraints rejected |
| `example.com##.advertisement`, `##[data-ad-slot]`, `example.com#@#.advertisement`                                         | Scoped/generic cosmetic selectors and exceptions                                  |
| IDs, stable classes, selected exact attributes, descendant/child combinations                                             | Restricted CSS grammar, up to four parts, 256 characters                          |
| Regex network rules, unanchored generic substrings, scriptlets, procedural selectors, redirect/removeparam/header options | Rejected with line numbers; never silently treated as supported                   |

Limits: 2 MiB fetched list/text; 100,000 lines; 1,024 characters per line; 512-character
network patterns; at most 12 lists / 8 MiB aggregate stored list text; 100,000 custom-rule
characters. A fetch has a 15-second signal deadline, no credentials/referrer, and
rejects redirects and HTML login pages. Parser workers have a five-second deadline.
Custom editor errors prevent saving. Imported list errors can be explicitly skipped
only after preview; their original text is retained for diagnostics, not executed.

DNR dynamic cap is conservatively 5,000 including safety rules, compatible with the
Chrome 120 baseline. Static shared capacity is checked using the API. Session exceptions
are kept separate (up to 100 paused domains, currently three grouped rules). Quota
failure rejects the update rather than truncating protection. No regex quota is used.
At most 200 accepted cosmetic rules may be enabled. Full EasyList/EasyPrivacy corpora
will usually exceed these limits and contain unsupported syntax; use selected compatible
subsets. The bundled starter sets are original, not licensed full upstream snapshots.

DOM work: one observer; 100 ms mutation coalescing; at most 100 queued roots, 500 hidden
elements, 100 matches per selector/subtree; cooperative 16 ms / 2,000-query pass budget.
Deferred rule work continues in later passes, but overflow mutation roots can be dropped
and flagged. A native selector call cannot be interrupted: this is not a hard CPU limit.
The controller checks only URL equality once a second for SPA changes, without sending
those values or patching page history. Pagehide/cached-page lifecycle and explicit disposal
stop/resume work. No duplicate observer on re-injection. Main document only, no iframe or
shadow-root traversal. DOM diagnostics can say “not matching”, not “this website is broken”.

Undo restores inline values owned by PageForge and stops automatic cosmetics for this
document until reload/settings refresh/SPA reauthorization. Zapper Undo also removes its
last saved rule. Toolbar Undo does not erase durable rules. A full reload is needed to
retry previously blocked network resources. Styles later replaced by the site are not
blindly overwritten. Form/main guards and match caps reduce mistakes, not eliminate them.

## Permissions and privacy

| Permission                      | Change / request point                       | Purpose                                                                                  |
| ------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `declarativeNetRequest`         | New, optional; Save enabled protection       | Local block/allow rules and native badge without capturing request content               |
| `contentSettings`               | New, optional; Save enabled popup protection | Only popup policy for explicitly listed exact hosts                                      |
| Existing optional HTTP(S) hosts | Cosmetic site Save or explicit list Fetch    | Selected DNS sites/subdomains, or separately opted-in all sites; chosen public list host |
| Existing `activeTab`            | Toolbar invocation                           | Current-tab diagnostics and explicit zapper/undo requests                                |
| Existing `scripting`            | No new install permission                    | Registered, isolated document-start cosmetics after host opt-in                          |
| Existing optional `alarms`      | Click five-minute troubleshooting pause      | Restore session exceptions; browser must run; sleep can delay                            |

Required install permissions remain storage, activeTab, scripting and offscreen.
No tabs, cookies, webNavigation, debugger, webRequestBlocking or debug feedback
permission was added. Existing observational webRequest remains solely Phase 3.
No passive browsing-history recorder or blocked-request URL log is implemented.

`getMatchedRules` uses an explicit toolbar/activeTab request. Only matching block-rule
IDs/timestamps from Chrome's available five-minute window are kept in trusted session
storage; at most 100 recent entries are displayed, with the returned match count.
Expired snapshots are omitted/deleted on subsequent reads, and all session data clears
on browser restart. They are not a lifetime statistic or a complete request log. Native
badge counts and diagnostics can differ in scope. API errors/quota are visible, not zero.

Blocker configuration/list text uses `pageforge-blocker-v1` IndexedDB; an enabled/update
signal uses chrome.storage.local. Temporary pauses use chrome.storage.session and expire
on alarms/wake; restart restores protection because session rules/pauses disappear. No
new offscreen document, application server, telemetry, external JS, executable remote
filter options, AI, API key, account or native helper is involved. Page scripts inspect
selector attributes/structure only, not text content, password fields or form values.
User-selected selector attributes can be site-specific; inspect permanent rules before
sharing a configuration export. The export contains configuration only, not match activity.

## Files created and modified

New: `src/blocker/` (types, config, parser/worker/client, bundled lists, compiler,
policy, installer, store, fetcher and page controller/cosmetics/selector/zapper);
`src/background/blocker.ts`, `blocker-state.ts`; `src/ui/blocker*.tsx`,
`blocker-client.ts`, `styles/blocker.css`; `blocker.html`; `scripts/build-filters.ts`;
`public/rules/*.json`; `tests/blocker/`, `tests/browser-engine/blocker.spec.ts`,
`tests/fixtures/blocker*`, `pixel.svg`; this report and `docs/results/phase4/`.

Updated: manifest/version/lock, Vite and build inputs, Vitest include, background message
routing, shared UI navigation/popup/options copy/styles, manifest/UI/extension tests,
README and PLAN. The existing CI commands automatically include the new suites; no
hosted CI run was performed. Download source and historical Phase 1–3 reports are unchanged.

## Exact commands

From the extracted source directory with Node 24 LTS:

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:engine-browser
npm run test:preview
npm run test:e2e
npm run package
```

Optional independent Phase 2 Node memory regression: `npm run test:memory`. It was
not rerun for Phase 4; the actual browser 500 MiB regression was run. Select an installed
browser with `PAGEFORGE_CHROMIUM_PATH=/absolute/path/to/full/chromium`. For E2E use
extension-capable Chromium, not a headless-shell-only executable. The delivered source
includes local Git history; extension ZIP must be extracted before Load unpacked.

For manual fixtures, keep two terminals running:

```sh
npm run dev -- --port 5175 --strictPort
npm run fixtures:range
```

Visit `http://127.0.0.1:5175/tests/fixtures/blocker-manual.html` (no auto-hiding test
harness on this page). Download fixtures remain at `http://127.0.0.1:4180/fixture-page`.
These loopback development servers are not an application-server dependency.

## Automated results

Run on 2026-12-10; local fixtures only. Final command results:

| Command                                                             | Result                                                                                       | Scope                                                                            |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `npm run check`                                                     | 135 tests / 21 files passed; lint, formatting, strict TypeScript and production build passed | Original 113 tests plus 22 blocker tests                                         |
| `PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:engine-browser` | 11 passed                                                                                    | Five existing download regressions plus six real DOM blocker tests               |
| `PAGEFORGE_CHROMIUM_PATH=/tmp/chromium npm run test:preview`        | 5 passed                                                                                     | Four existing UI checks plus blocker dashboard validation/theme/responsiveness   |
| Full Chromium `npm run test:e2e -- --max-failures=1`                | **Blocked before assertions**                                                                | One browser-launch failure; 12 tests not run; no extension API assertions passed |

The extension-capable Chromium executable failed creating its profile singleton socket:
`socket() failed: Operation not permitted`. This environment restriction was reproduced
at baseline and after implementation. DNR, contentSettings and live permission behavior
therefore remain unverified; passing mocked policy tests does not establish those APIs work.
The two added packaged-extension tests are supplied for a capable local Chrome environment.
Manual Chrome/Edge and hosted CI were not run.

The 500 MiB browser regression streamed 524,288,000 bytes through the real worker, OPFS
and IndexedDB in 12.8 seconds. Sampled worker JS heap plus ArrayBuffer growth was
12,797,654 bytes (12.20 MiB), below the 64 MiB test threshold; largest network chunk
was 65,536 bytes. Process-tree RSS was unavailable, **not measured as zero**. This does
not establish a bound on total browser memory or an extension speed advantage. See
[`memory-browser.json`](results/phase4/memory-browser.json) for measurement details/hash.
No new 1/4/8 segment benchmark was run because the download engine was unchanged.

Blocker tests cover parser supported/rejected syntax; rule generation/precedence/quotas;
rollback; import/export; list fetch limits; sender authorization; never-touch and host
revocation; backend rejection of invalid custom rules; native popup exceptions; accurate
URL-free snapshots/expiry; cosmetics/zapper/undo; observer disposal; SPA and simulated
cached-page lifecycle; and 20,000-node/mutation-burst work budgets. The latter measures
bounded work and local behavior, not all websites or real browser back/forward caching.
Desktop and narrow dark-theme dashboard screenshots were inspected; no horizontal
layout overflow was observed. Historical Phase 1–3 reports remain unchanged.

## Manual Chrome checklist — not run here

Record Chrome version, OS and each result in a disposable profile.

- [ ] Load extracted extension/dist, version 0.4.0; no errors, blocker off, static sets disabled,
      no HTTP(S) extension requests on opening dashboard, downloads unchanged.
- [ ] Enable global/network protection, save, approve only DNR. Check enabled static sets and
      real badge behavior. Network activation must not require all-sites content access.
- [ ] Add `127.0.0.1` as a Cosmetic site, save/grant/reload the manual fixture. Ad container
      hides; legitimate main article and password form remain visible; password stays untouched.
- [ ] Insert late ad; change SPA route; navigate away/back. Verify one controller, no duplicated
      panels, reversible hiding. Disable cosmetics and check restoration/cleanup.
- [ ] Enable promotional overlays, reload, click Lock scroll. The fixed overlay hides and
      scrolling restores. Undo page hiding restores the previous styles. Consent hiding must
      never click Accept/Reject; it is disabled by default.
- [ ] Open Element Zapper from the real toolbar. Select a sponsored card; verify two matches,
      Preview, Hide permanently, reload, then remove that rule or Undo immediately in the picker.
      Try Hide once, Block similar and Escape. Broad/hashed/form/root selections must be refused
      or restricted; match counts must reflect actual elements.
- [ ] Add custom `||127.0.0.1/tests/fixtures/pixel.svg*$image`, validate/save, then click Request
      tracking-pixel fixture. Compare blocked behavior with protection off and a site exception.
      Inspect blocked matches from the toolbar; dashboard shows rule IDs, never URL/history logs.
- [ ] Test domain blocklist on disposable local hosts and a `$document` rule; allowlist/never-touch
      must take precedence after reload. Do not test blocking on a live payment transaction.
- [ ] Add invalid custom `##body` and `$redirect` rules; no unsafe update should be installed.
      Import a chosen small list with mixed supported/unsupported syntax; inspect rejected lines,
      explicitly stage supported entries, save, toggle, update, search and remove the list.
- [ ] Exceed dynamic/cosmetic/text quota: previous protection remains usable; error is clear.
      A list fetch must happen only when clicked, omit credentials, and reject redirected/HTML/
      oversized responses. Merely enabling a stored list must not fetch it.
- [ ] Set `127.0.0.1` under Popup protected sites; enable popup control and approve its permission.
      Test Open test popup and a native setting inspection. Add a popup-only exception, confirm
      PageForge removes its override (the browser may still block). Never-touch sites receive no override.
- [ ] Pause fixture host for five minutes; reload and verify network/cosmetics/native override
      pauses. Leave browser running; wait for restoration, then reload. Test Resume now and
      browser restart; session pauses must not persist forever. Device sleep may delay alarms.
- [ ] Revoke cosmetic host permission and verify existing hiding is restored and new injection
      stops. Re-enable only intentionally. Check never-touch changes on an already open page.
- [ ] Export configuration, reset, import: imports stage disabled and make no network request;
      review/enable/save explicitly. Reset must not erase OPFS, queue, settings or downloaded files.
- [ ] Repeat Phase 3 interception OFF/ON, protected fallback, 50-URL preview, queue restart and
      download scheduling. Repeat 500 MiB, pause/resume/changed ETag/hash/export with blocker on.
      PageForge-origin downloads must not match its own blocking rules.
- [ ] Run all commands above, including full extension E2E. Check keyboard navigation, labels,
      200% zoom and light/dark themes. Record any actual news-site test separately; no coverage
      conclusion follows from the local fixtures alone.

## Manual Edge checklist — not run here

Use a separate Edge profile; record Edge version/OS. Do not infer Edge results from Chrome.

- [ ] Load unpacked, version/error/permission checks; default-off and no unsolicited requests.
- [ ] Repeat Chrome checklist network/pixel/blocklist/allowlist/never-touch/quota/list cases.
- [ ] Repeat cosmetic forms, late insertion, SPA/back navigation, consent/scroll and undo cases.
- [ ] Repeat zapper hover/preview/match count/permanent/similar/one-time/Escape cases.
- [ ] Verify native popup settings and exceptions, including enterprise-policy restrictions.
- [ ] Verify current-tab rule inspection/native badge and honest unavailable/error messages.
- [ ] Verify five-minute pause, sleep/restart restoration, revoked host grants and no reinjection.
- [ ] Verify configuration export/reset/import and responsive light/dark/keyboard/zoom UI.
- [ ] Repeat all Phase 3 download integration checks and Phase 2 large-file/recovery/export cases.
- [ ] Run extension automation with a compatible installed Edge/Chromium path where supported;
      record unsupported automation separately from manual behavior.

## Known limits and remaining acceptance

No real-world ad-blocking effectiveness measurement was performed. Small starter lists and
a safe subset are not full EasyList/EasyPrivacy/uBlock parity. There is no semantic sponsored-
content recognition, universal malicious-redirect classification, generic anti-adblock solver,
login/payment proof, or guaranteed popup suppression. A site can change markup or fight styles;
use undo/exception/pause and report a fixture. Never-touch defaults cover a starter set, not every bank.

No URLs in request diagnostics means no detailed URL request log; activeTab snapshots are scoped
and may be unavailable/rate-limited. Source-map-to-rule IDs change when lists are recompiled;
old snapshots are historical IDs, not a promise of a stable rule identity across updates.
Domain exceptions are intentionally broad over their domain's initiators/destinations, and
fresh frame allowAllRequests applies after navigation. Existing requests/frames need reload.

Full browser DNR/contentSettings/permission-prompt acceptance remains unverified here. Unit
mocks and DOM harnesses do not substitute for packaged-extension integration. Store approval
is not guaranteed. No DRM bypass, stream manipulation, site extractor, userscript manager,
Phase 5 style editor or native helper was added. Existing limits remain: DRM streams cannot
be downloaded, site modules can break when sites change, true IDM-level capability needs the
optional native helper, and users are responsible for site terms and copyright law.

Primary references: [DNR](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest),
[content settings](https://developer.chrome.com/docs/extensions/reference/api/contentSettings),
[scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), and
[optional permissions](https://developer.chrome.com/docs/extensions/reference/api/permissions).

Phase commit title: `feat: add local declarative and cosmetic blocker (phase 4)`.
Phase 5 remains unstarted and requires new authorization.
