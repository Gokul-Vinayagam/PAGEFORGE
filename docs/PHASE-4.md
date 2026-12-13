# Phase 4 — Ad and tracker blocker

Implementation started 2026-12-10. Phase 4 only. Phase 3 baseline is commit
`596c26d`; its manual acceptance remains unverified, not silently ticked. The user's
explicit Phase 4 instruction authorizes proceeding. Earlier delivery reports stay
historical. Download engine, queue and offscreen source files were preserved unchanged in the initial Phase 4 delivery. The subsequent acceptance audit fixes engine completion visibility and queue startup ordering.

## Acceptance audit — 2026-12-10

**PENDING — USER ACTION REQUIRED.** Full extension-capable Chromium launch is
**BLOCKED** here before assertions by the profile-singleton socket restriction.
No personal Chrome or Edge result is inferred. The earlier delivery results below
are historical; current results and fixes are in [ACCEPTANCE-AUDIT.md](ACCEPTANCE-AUDIT.md).
Phase 5 remains unauthorized.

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

The initial Phase 4 implementation was additive: `src/downloads/`, `src/integration/` and
`src/offscreen/` had no Phase 4 source changes. The subsequent audit includes the small
download completion/startup fixes listed in ACCEPTANCE-AUDIT.md. The blocker has a separate broker,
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

Supported examples (shown outside a Markdown table so ABP pipes remain literal):

```text
! comment
[Adblock Plus 2.0]
||ads.example^
||ads.example/path*
@@||ads.example/allowed*
||ads.example^$script,image,third-party,domain=news.example|~safe.news.example
||ads.example^$xmlhttprequest,~third-party,match-case
news.example##.advertisement
news.example#@#.advertisement
##[data-ad-slot]
```

Supported resource names: script, image, stylesheet, xmlhttprequest, subdocument,
font, media, ping, websocket, other, document. Negated types are supported; default
excludes main-frame navigation. Duplicate party/domain constraints are rejected.
CSS is restricted to IDs, stable classes and selected exact attributes with up to
four descendant/child parts, 256 characters. Regex/unanchored network rules,
scriptlets, procedural selectors, redirect/removeparam/header options are rejected
with line numbers, never silently treated as supported.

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

| Permission                      | Change / request point                                     | Purpose                                                                                                                                                                                                     |
| ------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `declarativeNetRequest`         | Required (Chrome MV3); active only when protection enabled | Required by Chrome/Edge MV3 for static `declarative_net_request.rule_resources` (`ads`/`trackers`, `enabled: false` by default); local block/allow rules and native badge without capturing request content |
| `contentSettings`               | New, optional; Save enabled popup protection               | Only popup policy for explicitly listed exact hosts                                                                                                                                                         |
| Existing optional HTTP(S) hosts | Cosmetic site Save or explicit list Fetch                  | Selected DNS sites/subdomains, or separately opted-in all sites; chosen public list host                                                                                                                    |
| Existing `activeTab`            | Toolbar invocation                                         | Current-tab diagnostics and explicit zapper/undo requests                                                                                                                                                   |
| Existing `scripting`            | No new install permission                                  | Registered, isolated document-start cosmetics after host opt-in                                                                                                                                             |
| Existing optional `alarms`      | Click five-minute troubleshooting pause                    | Restore session exceptions; browser must run; sleep can delay                                                                                                                                               |

Required install permissions are `storage`, `activeTab`, `scripting`, `offscreen` and `declarativeNetRequest` (Chrome/Edge MV3 requires `declarativeNetRequest` in `permissions` when declaring static `rule_resources`; starter rulesets remain disabled by default until Global protection is saved on).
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
hosted CI run was performed. At the original Phase 4 delivery, download source and Phase 1–3 reports were unchanged. This audit updates Phase 3 acceptance instructions.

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

## Original Phase 4 delivery results — historical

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

## Numbered Chrome and Edge acceptance procedure

Run every case below twice, once in a disposable **Chrome** profile and once in a
separate disposable **Edge** profile. The actual-result fields intentionally start
NOT TESTED; automated mocks/DOM harnesses are not results of these manual steps.
Record browser version, OS, time, observed result/error and PASS/FAIL/BLOCKED for each.
Use only generated fixture files; they are not valid ZIP/media files despite their names.

1. Build from the audited source: `npm ci`, `npm run check`, `npm run package`.
2. In terminal A run `npm run fixtures:range`. Leave it running on port 4180.
3. In terminal B run `npm run dev -- --port 5175 --strictPort`. Leave it running.
   Do not run the automated browser-engine suite while terminal A occupies port 4180;
   that suite owns its own Range fixture server.
4. Chrome: open `chrome://extensions`, enable Developer mode, Load unpacked → `dist`.
   Edge: open `edge://extensions`, enable Developer mode, Load unpacked → the same
   `dist` folder in the separate profile. Record version 0.4.0 and any extension errors.
   On updates click Reload on the extension card and reload extension/site tabs.
5. Pin PageForge and use its **real toolbar popup** for activeTab tests. Opening
   `popup.html` in a normal tab does not grant activeTab. Open Downloads and Blocker
   using their navigation links. Keep the browser's Downloads page available
   (`chrome://downloads` or `edge://downloads`).
6. Fixture aliases in the cases: **D** = `http://127.0.0.1:4180`; **B** =
   `http://127.0.0.1:5175/tests/fixtures/blocker-manual.html`. Replace `D` in URLs with
   the full origin, not the literal letter. Reload B after changing protection.
7. Use a disposable profile for crashes/restarts. Close all its windows and disable
   that profile's background-app setting for a complete browser exit; verify no
   processes for that profile remain. Never kill an unrelated working profile.
   A browser exit can independently interrupt its own downloads. For service-worker
   sleep tests close DevTools (it keeps workers alive), wait at least 45 seconds,
   then reopen the toolbar. Use the extension card's Inspect service worker link only
   for the explicitly listed diagnostic commands, then close that inspector.

To read state without changing it, the **extension service-worker DevTools console**
can run `await chrome.permissions.getAll()` and `await chrome.alarms.getAll()`.
The manager's DevTools → Application → IndexedDB → `pageforge-downloads-v1` → `jobs`
shows persisted segment maps; OPFS files are under `pageforge-downloads/<job-id>.part`.
Do not paste real account URLs or secrets into these fixtures or reports.

### P4-01. Defaults, native network permission and global switch

**Preconditions:** Fresh profile or Reset blocker; Downloads already checked.

**Action:** Open Blocker; leave all options unchanged, inspect network activity. Enable Global protection and Save; decline prompt once, then approve. In worker console inspect getEnabledRulesets()/getDynamicRules() under chrome.declarativeNetRequest. Disable Global and save.

**Expected:** No initial list requests/rules enabled. Decline leaves previous settings. Approved network protection installs ads/trackers and safety rules, without all-sites read access. Global OFF removes its static/dynamic blocks and page hiding; completed downloads remain.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-02. Static starters and tracker switch

**Preconditions:** Global/network ON; Rules & bundled sets expanded.

**Action:** Uncheck Advertising starter, Save, inspect enabled rule IDs. Re-enable; turn Tracker protection OFF/ON and save; independently toggle Analytics / tracking starter.

**Expected:** ads and trackers are enabled only under their respective switches. Bundles contain 12 and 11 network rules. This confirms installed sets, not real-world coverage; no full EasyList claim.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-03. Dynamic pixel blocking and block counters

**Preconditions:** B active. Global/network ON. Rules & bundled sets open.

**Action:** Enter ||127.0.0.1/tests/fixtures/pixel.svg*$image as Custom rules, Validate & diagnose, Save. On B click Request tracking-pixel fixture. Invoke real toolbar → Inspect blocked matches, then dashboard → Refresh diagnostics.

**Expected:** Pixel fails while matching rule is on; with network OFF it loads. Snapshot contains actual block rule IDs/timestamps, not URLs or a lifetime count; API failure is visible. Native badge is browser action count. Reload between comparisons.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-04. Allowlist, blocklist and never-touch precedence

**Preconditions:** Global/network ON; disposable loopback fixtures only.

**Action:** Add 127.0.0.1 to Blocked domains and Save; try navigating to D/fixture-page. Add same domain to Allowlisted domains, Save/reload. Remove allowlist, add it under Settings → Never-touch domains, save/reload. Remove all test exceptions after.

**Expected:** Blocklist can block navigation; allowlist/never-touch override it, with conflict diagnosis. Page tools/cosmetics refuse never-touch. Previously blocked requests need reload; do not test on a live payment flow.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-05. Feature-specific per-site exceptions

**Preconditions:** Pixel rule active, B cosmetic host granted, popup host set in later case.

**Action:** In Sites, exceptions & troubleshooting enter 127.0.0.1, choose Network only exception, Allow this site / feature, Save/reload. Repeat for Cosmetics only and Popups only, removing prior exception between cases.

**Expected:** Only chosen feature receives exception. Per-site All protection disables all three. Other features retain their settings; exceptions reveal native popup policy rather than forcing Allow.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-06. Permission-limited cosmetics

**Preconditions:** Global ON; network may be OFF. No loopback cosmetic grant.

**Action:** Add 127.0.0.1 to Cosmetic sites, Save, decline host prompt; inspect B. Repeat approving, reload B. In a fresh profile repeat with Network blocking OFF.

**Expected:** Decline causes no injection/hiding. Approval hides #ad-banner while main article/form remain visible. Cosmetic-only protection requires selected host access, not DNR permission. Broad all-sites access is requested only when its explicit checkbox is selected.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-07. Late DOM, SPA and clean undo

**Preconditions:** B granted; cosmetics ON; no custom pixel-related exception needed.

**Action:** Click Insert late ad, then Change SPA route. Invoke toolbar Undo page hiding; insert another late ad. Reload, navigate away/back and repeat Undo. Disable cosmetics and save.

**Expected:** Late ads hide; route change reauthorizes/reapplies once. Undo restores styles and stops automatic hiding until reload/settings refresh/SPA. No duplicate controller/panel; disable restores existing styles. Remove a hidden fixture node and inspect diagnostics: hidden count drops without needing another insertion. Real back/forward caching is observed separately from simulated lifecycle tests.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-08. Forms, editable roots and recycled ads — audit regression

**Preconditions:** B granted, ad banner hidden by cosmetics.

**Action:** In B DevTools append a form/input into #ad-banner: const f=document.createElement("form"); f.append(document.createElement("input")); document.querySelector("#ad-banner").append(f). Add divs with class advertisement and contenteditable="" or role="main". Wait 300 ms.

**Expected:** Container becomes visible when form arrives; editable and role-main roots stay visible. Form values are not read. This conservative guard is not proof every site login/payment control is recognized.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-09. Data attributes and site-owned styles — audit regression

**Preconditions:** B granted. Custom rule 127.0.0.1##[data-ad-slot] saved.

**Action:** In B console create a div with id audit-dynamic and text Fixture; append it, wait 300 ms; set data-ad-slot=fixture, wait for hide. Then set its style.display="grid" and remove data-ad-slot. Invoke Undo.

**Expected:** Data attribute change triggers hiding; after removal it becomes visible with site-owned display:grid preserved. No PageForge overwrite of a newer site style.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-10. Promotional and cookie overlays

**Preconditions:** B granted; Promotional overlays and Cookie-consent overlays initially OFF.

**Action:** Enable Promotional overlays/Save/reload; click Lock scroll for overlay test. Inspect overflow then Undo page hiding. Separately add a div class cookie-consent-overlay and fixed positioning with text Fixture; enable Cookie-consent overlays and reload/recreate it.

**Expected:** Fixed promotional overlay hides and locked scrolling restores where safe; Undo restores owned prior styles. Cookie overlay hides only when explicitly enabled; no Accept/Reject click or consent value changes. Protected/live-dialog guards can intentionally leave overlays visible.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-11. Zapper hover, once and Escape

**Preconditions:** B granted, cosmetics ON; sponsored cards visible (remove any prior sponsored rule).

**Action:** Toolbar → Element Zapper; close toolbar, hover first sponsored card, click; observe match count. Click Hide once, Undo, then Escape.

**Expected:** Clear highlight; count reflects selector. Hide once affects selected card only and creates no durable rule. Undo restores it; Escape removes controls/listeners without changing page form values.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-12. Zapper permanent, similar and durable undo

**Preconditions:** Same fixture, no sponsored rule.

**Action:** Select sponsored card; Hide permanently must initially be disabled. Click Block similar elements, inspect 2 matches, Preview hide, Hide permanently. Immediately click Undo and reload; repeat save and reload without undo, then remove the exact saved line in Custom rules.

**Expected:** Preview shows both cards; save adds hostname-scoped selector; immediate Undo removes saved rule and restores page. Saved rule survives reload until removed. Broad/no stable/form/root selections refuse permanent save or hiding as described.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-13. Paste, rejected syntax, staging and list search

**Preconditions:** Filter list manager open, no list enabled from this test.

**Action:** Paste contents of tests/fixtures/blocker-list.txt; Validate list. Name Audit fixture, choose custom, Stage supported rules (skip rejected lines); inspect B BEFORE saving, then Save. Search Audit; toggle list off/on and save; Review/update, change text and restage; remove and save.

**Expected:** 3 network + 1 cosmetic supported, 2 rejected lines with reasons. Staging alone changes no installed rules. Save activates only accepted subset; version/hash changes on restaging; search/toggle/remove work. No remote code or scriptlets accepted.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-14. Explicit URL fetch and failure paths

**Preconditions:** Loopback user-selected list source; no fetch until click.

**Action:** Enter http://127.0.0.1:5175/tests/fixtures/blocker-list.txt; click Fetch selected list for review, decline then approve host grant in fresh profile. Try http://127.0.0.1:4180/redirect and /downloads/login.zip and /oversized-list. Try a URL containing ?token=fixture.

**Expected:** Fetch is explicit, credential/referrer-free and capped at 2 MiB; redirect/HTML/oversize/query input fails visibly. Merely enabling or reopening a stored list makes no fetch. Supported/rejected preview precedes Stage/Save.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-15. Invalid custom rules, quotas and rollback

**Preconditions:** Known working pixel rule; export it first.

**Action:** Try ##body and ||ads.example^$redirect=noop.js in Custom rules; Save. Then paste 5,001 unique rules generated by Array.from({length:5001},(_,i)=>"||q"+i+".example^").join("\n") into a list, Validate/Stage/Save. Separately use 201 unique cosmetic rules ##.fixture-N.

**Expected:** Custom invalid rules refuse save. Dynamic total >5,000 or enabled cosmetic >200 fails without truncating/replacing working protection; visible error. The public UI cannot force shared native quota exhaustion; mocked rollback tests cover it, real API failure remains unverified unless observed.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-16. Config import/export and malformed data

**Preconditions:** Export current configuration through dashboard to JSON.

**Action:** Reset blocker; import exported file, inspect switches before Save. Try a copy with version:99, a nonboolean enabled, duplicate list IDs, and a file >20 MiB (generated locally). Restore original file, enable deliberately and save.

**Expected:** Reset affects only blocker; host grants/downloads remain. Import stages OFF, makes no fetch/grant and applies only on Save. Malformed/oversize import rejects with error; accepted export preserves rules/list metadata, not request activity.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-17. Native popup policy and revocation — audit regression

**Preconditions:** B active; Popup protected sites contains 127.0.0.1; popup switch initially OFF.

**Action:** Enable popup protection, Save/approve contentSettings. On B click Open test popup. In worker console read await chrome.contentSettings.popups.get({primaryUrl:"http://127.0.0.1:5175"}). Add popup exception and repeat. Remove contentSettings via browser permission controls or extension worker console await chrome.permissions.remove({permissions:["contentSettings"]}).

**Expected:** Setting reports block while enabled. User-gesture popup behavior may vary; record actual opening separately. Exception restores browser policy. Revocation turns popup feature off while DNR/cosmetic restoration still works; never-touch sites get no override. No window.open patching.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-18. Temporary pause, expiry and restart

**Preconditions:** Pixel rule/cosmetics active for B; all persistent exceptions removed.

**Action:** Enter 127.0.0.1 → Troubleshoot: pause 5 minutes; approve alarms. Reload B, test pixel/cosmetics. Leave browser running five minutes, reload; repeat with Resume now. Repeat pause then full browser restart.

**Expected:** Network/cosmetics/native popup override pause together. Expiry/Resume now restores protection; session pause does not persist indefinitely after restart. Device sleep can delay alarms. No automatic filter-list download.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-19. Host/DNR revocation and never-touch updates

**Preconditions:** B cosmetic grant active and hidden ads; network protection ON.

**Action:** Revoke loopback site access, then reopen toolbar/refresh settings; reload B. Regrant intentionally. Add 127.0.0.1 to never-touch while B is open; Save. Separately revoke declarativeNetRequest using worker console chrome.permissions.remove({permissions:["declarativeNetRequest"]}).

**Expected:** Existing page hiding restores and later injection is denied after host removal/never-touch refresh. DNR revocation disables network protection without requesting it again or disabling otherwise-authorized cosmetics. Re-enable only through explicit Save prompt.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-20. Worker wake, reload and browser restart

**Preconditions:** Persist pixel rule, list toggles, site exception and cosmetics. No temporary pause.

**Action:** Close service-worker inspector and wait >=45 seconds; invoke toolbar, request pixel. Reload extension, reload B; fully exit/restart browser and repeat. Inspect static/dynamic/session rules and registered scripts via worker console.

**Expected:** Persisted rule classes and authorized scripts reconcile after wake/reload; temporary session rules clear or expire. No duplicate observers, lists/refetches or loss of download settings. A brief under-blocking window during cross-class reconciliation is documented, not claimed impossible.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-21. Long page and observer work limits

**Preconditions:** B granted; remove permanent zapper rules; Custom rule 127.0.0.1##.ordinary-row.

**Action:** In B console append 20,000 divs of class ordinary-row using a DocumentFragment. Use toolbar Page diagnostics, then Undo. Insert a burst of 500 elements afterward.

**Expected:** Broad >100-match subtree is guarded; page remains usable; diagnostics report guard/work-cap rather than invented success. Undo disconnects cosmetics. Native selector queries are not a hard 16 ms CPU guarantee; record any freeze/heap growth.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-22. Privacy, coexistence and UI regression

**Preconditions:** Clean profile or recorded config; Phase 3 fixture downloads available.

**Action:** Open all extension pages idle and inspect Network. Export config and inspect session snapshot after toolbar matches. Use keyboard navigation, dark/light theme, 390px narrow window and 200% zoom. Repeat P3-09, P3-16, P3-17 and P3-24 with protection enabled.

**Expected:** No telemetry/remote JS/automatic list traffic; snapshots have IDs/timestamps only, exports no history. UI labels and focus usable; no horizontal overflow. Download originals preserved, 500 MiB/export works and own-origin engine requests remain exempt.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

### P4-23. Party, resource and domain constraints

**Preconditions:** Global/network ON; no allowlist/never-touch/site exception for loopback. No other pixel-blocking list/rule enabled.

**Action:** Save custom `||127.0.0.1/tests/fixtures/pixel.svg*$image,third-party`. On B click Request tracking-pixel fixture. Open `http://localhost:5175/tests/fixtures/blocker-manual.html`; in its DevTools console run `const i = new Image(); i.src = 'http://127.0.0.1:5175/tests/fixtures/pixel.svg'; document.body.append(i);` and inspect Network. Change the rule to `||127.0.0.1/tests/fixtures/pixel.svg*$image,domain=127.0.0.1`, reload both pages and repeat. Finally use `$script` instead of `$image` and repeat the image requests.

**Expected:** Third-party rule permits the same-site B request and blocks the localhost-initiated cross-site image. Domain-constrained rule blocks only the 127.0.0.1-initiated request. Script-only rule does not block image requests. These are local DNR behavior checks, not third-party site effectiveness evidence.

**Actual Chrome:** NOT TESTED — user execution required; observed result: ______.

**Actual Edge:** NOT TESTED — user execution required; observed result: ______.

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

## Final browser acceptance continuation

The historical results above are preserved. Use the new
[47-case tracker](FINAL-BROWSER-ACCEPTANCE.md),
[Windows PowerShell guide](WINDOWS-ACCEPTANCE.md), and
[current verification report](FINAL-VERIFICATION.md) for the continuation from c29ced3.
Both browser acceptance gates remain pending; Phase 5 is not authorized.
