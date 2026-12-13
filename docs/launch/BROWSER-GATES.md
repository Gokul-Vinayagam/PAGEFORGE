# Browser acceptance remains separate from source publication

The original 47-case tracker per browser is unchanged. Current recorded results:
**8 PASS and 39 NOT TESTED for Chrome; 8 PASS and 39 NOT TESTED for Edge**.
Source publication does not accept the missing cases.

For each browser, the outstanding work comprises:

- **12 automation candidates after genuine installation and grants:** P3-03, 04,
  05, 06, 07, 08, 11, 17, 20, 21, 24 and P4-08. They have not been newly executed.
- **26 human-assisted cases:** P3-02, 09, 10, 12, 13, 14, 15, 16, 18, 19, 22, 23;
  P4-03, 05, 06, 07, 09, 10, 11, 12, 14, 17, 18, 20, 21, 22.
- **One criterion conflict:** P4-19 asks to remove DNR, now a required manifest
  permission. Do not remove it from the implementation. Test host revocation and
  never-touch behavior; clarify the impossible DNR-removal substep before full acceptance.

Use [the full unchanged criteria](../FINAL-BROWSER-ACCEPTANCE.md) and
[Windows instructions](../WINDOWS-ACCEPTANCE.md). Native dialogs, toolbar gestures,
OS file operations, real zoom, browser crashes and worker sleep need actual evidence.
The existing E2E suite pre-grants permissions in a disposable manifest copy; it does
not prove production prompts. DOM harnesses are not native-browser acceptance.

Historical reports describe 185 unit tests, 22 extension E2E, 16 worker/DOM and 6
preview tests plus 500 MiB memory verification. They are not newly run results.
Some referenced native evidence files are absent from the supplied repository.
Do not convert any missing, blocked or partial result into PASS.
