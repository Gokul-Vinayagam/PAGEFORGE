# Contributing to PageForge

PageForge is local-first. Contributions must preserve its download-integrity,
permission and privacy boundaries. Phase 3/4 browser acceptance is pending;
Phase 5 is not authorized. Discuss unrelated feature work before implementing it.
Repository-wide licensing is pending owner confirmation; see the
[proposal](docs/LICENSE-PROPOSAL.md). No contributor agreement or license grant is
inferred from this guide.

## Development

Use Node 24 LTS and the pinned package-lock.json. Run `npm ci`, then
`npm run dev` for a UI-only preview, or `npm run build` and load dist into a
**disposable** browser profile for real extension work. See the
[Windows instructions](docs/WINDOWS-ACCEPTANCE.md) and
[architecture](README.md#architecture-and-persistence).

Keep changes focused, strict TypeScript, small modules and explicit error states.
Use existing workers/storage/protocols rather than introducing a second architecture.
Do not add a permission, dependency or network request without documenting its need.
No telemetry, remote code, eval, captured credentials or user-profile test data.
Custom scripts, media extraction and native helpers are outside the current scope.

## Verification

- `npm run check`: lint, format, unit/contract tests, types and production build.
- `npm run test:engine-browser`: real worker/OPFS/DOM fixtures.
- `npm run test:memory`: generated 500 MiB integrity/RSS check.
- `npm run test:preview`: UI preview; not extension API acceptance.
- `npm run test:e2e`: full extension-capable Chromium, not headless-shell.
- `npm run package`: build the unpacked distribution and ZIP.

Use the explicit Chromium path setup in the Windows guide. Run suites sequentially;
they own fixture ports. Preserve previous reports before rerunning. A focused fix
needs a regression reproducing the failure, relevant checks, and broader tests when
its impact justifies them. Documentation-only changes can reuse byte-matched runtime
evidence and run lint/link checks; never describe reused results as a new test run.
Blocked/skipped startup is not PASS. New dependencies require license review.

## Pull requests and issues

Describe the concrete problem, changed behavior, scope and evidence. Include case IDs
from the acceptance tracker and actual commands/results/environment. Explain permission,
privacy, persistence and compatibility impacts. Do not delete assertions or historical
reports to obtain a pass. Keep screenshots and fixtures free of private URLs/credentials.
Follow the PR template. Report security concerns through [SECURITY.md](SECURITY.md),
not a public issue containing exploit details or private data.

No GitHub URL, successful hosted CI run, release or browser acceptance should be
claimed until it exists and is recorded. Publishing remains an owner decision.
