# Browser compatibility and acceptance

| Environment                       | Verified status                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------- |
| User's Chrome / Edge, Phase 1     | Accepted by user; historical acceptance remains valid                             |
| User's Chrome / Edge, Phase 2     | Accepted by user; historical acceptance remains valid                             |
| User's Chrome / Edge, Phase 3/4   | NOT TESTED in current tracker: 47 cases each, 94 fields                           |
| Full Chromium 156 in workspace    | E2E startup blocked by Unix-domain socket denial; zero extension assertions       |
| Lightweight Chromium 158 fixtures | 15 worker/DOM and 5 preview cases passed on Dec 11; not real-extension acceptance |
| GitHub-hosted CI                  | Workflow prepared; no hosted run or passing badge is claimed                      |
| Other browsers / mobile           | Not verified; not supported by a compatibility claim                              |

The manifest minimum is Chrome 120, not proof that all older qualifying Chrome/Edge
builds pass. Optional APIs, enterprise policy, popup behavior, user gestures and OS
file associations vary. Browser restart is different from worker sleep or extension
reload. A permission prompt must actually appear for its denial/approval case.

Use [WINDOWS-ACCEPTANCE.md](WINDOWS-ACCEPTANCE.md) with separate disposable installed
Chrome and Edge profiles and [all acceptance cases](FINAL-BROWSER-ACCEPTANCE.md).
The full Chromium E2E test copy pregrants fixture APIs/hosts, so even its eventual PASS
will not substitute for native permission prompts, context menus or output dialogs.
