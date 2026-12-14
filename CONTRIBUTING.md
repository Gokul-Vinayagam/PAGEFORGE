# Contributing to PageForge

PageForge's original code is proprietary. [LICENSE](LICENSE) grants no general
right to modify or redistribute it. Please obtain written permission from
Gokul-Vinayagam before preparing or submitting code changes. This guide is not a
contributor license agreement and does not silently assign contributors' rights.

## Reports and discussion

Reproducible bug reports, accessibility feedback and documentation corrections are
welcome through the channels described in [SUPPORT.md](SUPPORT.md). Security issues
belong in a private report following [SECURITY.md](SECURITY.md).

Use local fixtures. Include the affected version/commit, browser version, expected
behavior and exact reproduction. Do not attach private URLs, account data, cookies,
HAR files, personal profiles or licensed media.

## Authorized code changes

Keep strict TypeScript and focused tests. Preserve original-download handoff safety,
host and never-touch guards, explicit DRM refusal, reversible page tools and default-off
optional modules. Explain any permission, network or privacy change before implementation.

Use Node.js 24 and the committed lockfile. Run `npm run check` and the relevant browser
suites sequentially as described in the [README](README.md#development-and-verification).
Do not change tests to manufacture a passing result. Distinguish failed, blocked and
not-run checks from passes.

Preserve [component notices](public/THIRD-PARTY-NOTICES.txt). Dependency changes require
a license review. Do not attach compiled extension archives, WASM binaries or native
executables to issues or pull requests while the [distribution hold](docs/RELEASING.md)
remains. The owner reviews scope and rights before accepting a contribution.
