# Security policy

PageForge v0.4.0 is an acceptance candidate. Phase 3/4 Chrome and Edge verification
is pending; this repository makes no production-security certification or response-time
promise. See [the security design](docs/SECURITY-ARCHITECTURE.md).

## Reporting a vulnerability

No PageForge GitHub repository or private reporting contact is configured yet.
Until one is provided, report privately to the project owner in the existing private
project conversation. Do not invent an email address or send secrets in public issues.
After publication, use GitHub private vulnerability reporting **only if the owner has
enabled it**. If unavailable, ask for a private channel without disclosing exploit details.

Provide the commit/version, affected feature, expected vs observed behavior and a
minimal local-fixture reproduction. Include required grants, worker/browser lifecycle,
and whether an original download or saved file was affected. Redact real URL queries,
cookies, tokens, headers, account identifiers, form values and normal browser profiles.
Do not test against third-party accounts or access controls without authorization.

## Current review boundary

Prioritize early original-download cancellation, unauthorized host starts, persisted
credentials/private URLs, unsafe extension messages, OPFS/checkpoint corruption,
DNR rollback failures and cosmetics hiding essential controls. Preserve failing
reproductions and add regression coverage when fixed. Declare affected versions and
actual verification limits; no silent downgrade of acceptance criteria.

The owner should enable private reporting, review repository access and require CI
before public maintenance begins. No hosted security scan or independent audit is
claimed by this file.
