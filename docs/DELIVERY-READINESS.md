# Phase 3/4 acceptance and GitHub delivery readiness

Prepared **2026-12-13 (Asia/Kolkata)** from clean `main` at **482bff3**.
**Phase 3 PENDING; Phase 4 PENDING; final Phase 5 NOT AUTHORIZED.**
No GitHub repository, remote, tag, public release or final project license was created.
The supplied account URL `https://github.com/Gokul-Vinayagam` is not a repository
URL. No separate project remote was reused. Run `git log -1 --oneline` in the
source delivery for the new documentation/publication-preparation commit.

## Work completed

- Read the latest verification, 47-case tracker, supplied Windows guide, README,
  current plan and prior audit. Preserved the acceptance criteria and all results.
- Verified all **157** recorded test-input hashes still match. No runtime behavior,
  permission, dependency version or security boundary changed; no new runtime defect
  was confirmed. Prior fix FB-01 remains in 482bff3 with its eight passing regressions.
- Consolidated the original remaining phases into final Phase 5A–G without removing
  features; preserved the original plan under docs/history. This is planning only.
- Added feature/compatibility/security/release documentation, contributor guidance,
  issue/PR templates, changelog, genuine-screenshot placeholders and Node 24 selection.
- Improved CI: explicit full Chromium, sequential suites, separate result directories,
  always-retained evidence, packaged artifact and read-only/nonpersistent credentials.
- Added complete installed runtime dependency licenses to a non-executable public
  notice file that is included in dist/ZIP. Existing notices were not changed.
- Prepared MIT text with the exact requested copyright placeholder. No root LICENSE,
  package license metadata, license badge or official MIT claim was added.

## Actual verification: fresh versus reused

Current workspace: Linux, Node **24.24.0**, npm **11.21.3**. The current code is the
same tested runtime as the [Dec 11 record](FINAL-VERIFICATION.md); new work is repository
documentation/configuration plus dependency attribution. Repeating unaffected memory,
DOM and engine suites would not add evidence for these edits.

| Check                                 | Actual status                              | Evidence and decision                                                                                 |
| ------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `npm ci`                              | Prior PASS reused; not rerun               | Pinned lockfile/dependencies unchanged; installed dependencies reused read-only                       |
| `npm run check`                       | Prior PASS reused: 152 tests / 23 files    | All 157 recorded inputs match; fresh lint and package/typecheck/build cover changed delivery files    |
| `npm run test:engine-browser`         | Prior PASS reused: 15 cases                | No worker/OPFS/DOM change                                                                             |
| `npm run test:memory`                 | Prior PASS reused: 500 MiB + matching hash | No memory/streaming change                                                                            |
| `npm run test:preview`                | Prior PASS reused: 5 cases                 | No UI code change                                                                                     |
| `npm run test:e2e`                    | **BLOCKED**, not rerun                     | Current AF_UNIX probe still denies socket creation; prior full-Chromium launch passed zero assertions |
| `npm run lint`                        | Fresh PASS                                 | [Log](results/github-delivery-20261213/lint.log)                                                      |
| `npm run package`                     | Fresh PASS, includes typecheck/build       | [Log](results/github-delivery-20261213/package.log); isolated output tree preserves earlier artifacts |
| Workflow/forms/link/notice validation | Fresh PASS                                 | [Validation](results/github-delivery-20261213/validation.json); static checks, not a hosted CI run    |
| ZIP CRC and byte comparison           | Fresh PASS                                 | Only THIRD-PARTY-NOTICES.txt added; no existing entries changed or removed                            |
| Limited publication secret scan       | No signature matches                       | 243 pre-report working files and 316 historical blobs; not exhaustive secret detection                |

[Publication validation details](results/github-delivery-20261213/publication-validation.json).
The current Unix-domain socket probe returns `[Errno 1] Operation not permitted`.
Historical full Chromium failure: `socket() failed: Operation not permitted (1)`
in profile-singleton setup. Security restrictions were not bypassed; no launch loop,
weakened assertion, substituted browser or new extension-E2E PASS is claimed.

No native access to the user's installed Windows Chrome/Edge is available here.
All **P3-01–P3-24 and P4-01–P4-23**, in both browsers, remain **NOT TESTED**: 94 fields.
The hosted GitHub workflow is prepared and statically checked, not executed on GitHub.
The packaging comparison proves unchanged executable artifacts, not native API acceptance.

## Shortest remaining browser path

Use a new source folder and Node 24. Reuse existing unaffected test evidence; run the
remaining full extension E2E locally, sequentially, before manual fixture servers:

```powershell
npm ci
npx playwright install chromium
$env:PAGEFORGE_CHROMIUM_PATH = (node --input-type=module -e "import { chromium } from 'playwright'; console.log(chromium.executablePath())").Trim()
npm run test:e2e
Remove-Item Env:PAGEFORGE_CHROMIUM_PATH
```

Preserve existing output directories first if this is not a new source folder.
Record the actual exit/error; a failure does not turn into PASS because a build succeeded.
Then use sections 2–5 of [WINDOWS-ACCEPTANCE.md](WINDOWS-ACCEPTANCE.md):

1. Terminal A: `npm run fixtures:range` (4180).
2. Terminal B: `npm run dev -- --port 5175 --strictPort` (5175).
3. Launch installed Chrome and Edge one at a time in separate disposable profiles,
   verify profile paths, load dist through their extensions pages and record versions.
4. Execute the [47 cases per browser](FINAL-BROWSER-ACCEPTANCE.md). Send the filled
   tracker and sanitized failures. Do not send normal profiles, tokens or real URLs.

Keep all criteria and substeps. Native permission prompts, original preservation,
worker/browser restart, schedule, export, DNR/cosmetics and Zapper still need this evidence.
A passing fixture/mock or another browser is not a substitute.

## Licensing and publication

Proposed name for approval: **pageforge**.
Proposed description: **Local-first Chrome/Edge MV3 toolkit with resumable downloads,
opt-in ad/tracker blocking and privacy-focused page tools. No AI, accounts or telemetry.**
No repository URL is invented from the account name.

[MIT proposal](LICENSE-PROPOSAL.md): **Copyright (c) 2026 [CONFIRMED COPYRIGHT HOLDER]**.
Four production dependencies declare MIT, and complete notices are included.
The lockfile inventory also identifies development licenses; it is not permission to
relicense dependencies or distribute all tool binaries without their notices.

Publication remains pending an exact repository URL, usable authorization/session,
license decision and explicit push approval. `git remote -v` is empty; `gh auth status`
returned exit 1 with no authenticated account reported. No credentials were printed.
The [release guide](RELEASING.md) provides the exact later commands and guardrails.
GitHub account access, repository creation/visibility and release authorization are
not inferred from a profile URL. No tag or published release is claimed.

## Only outstanding user decisions and evidence

- Confirm the exact copyright-holder name and authorize final MIT adoption when ready.
- Approve the proposed repository name/description; supply an exact repository URL
  and explicit remote/push authorization when ready. No creation is authorized now.
- Supply actual Chrome/Edge case results and local E2E evidence; these are tests,
  not an approval that can be assumed. Failed cases need their focused fixes.
- After Phases 3/4 are accepted, explicitly authorize final Phase 5. Its full original
  feature scope remains in PLAN; no implementation has started.

Actual credit usage and remaining balance are not exposed to this agent. The user
reported 100%; no consumption estimate, guaranteed 5% reserve or week-long delivery
promise is invented. Work reused valid results and avoided another full audit.

Most efficient next action: run the short local E2E path and the existing tracker
while reviewing the MIT/name proposal. The next prompt should provide the filled
tracker and logs, the exact copyright name and the exact repository authorization;
request focused failure fixes and a Phase 5 readiness decision before implementation.
