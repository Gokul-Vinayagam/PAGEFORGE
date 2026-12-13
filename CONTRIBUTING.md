# Contributing to PageForge

PageForge is local-first across all five planned phases (`v0.5.0`). Contributions must
preserve its original-download safety invariant, least-privilege permission model,
explicit DRM refusal, and offline privacy guarantees. Repository-wide licensing is
pending final owner confirmation; see [LICENSE-PROPOSAL.md](docs/LICENSE-PROPOSAL.md)
and [FFMPEG-LICENSING.md](docs/FFMPEG-LICENSING.md). No contributor agreement or
license grant is inferred from this guide.

## Development

Use Node.js 24 LTS and the pinned `package-lock.json`. Run `npm ci`, then:

- `npm run dev` for a standalone UI preview without extension APIs
- `npm run build` and load `dist/` into an **isolated disposable** Chrome/Edge profile
  to test extension behavior

Keep changes focused, strict TypeScript (`tsc --noEmit`), formatted (`prettier`), clean
under `eslint --max-warnings 0`, and modular without duplicating shared helpers.

- Never add permissions, external network requests, telemetry, accounts, or `eval()` /
  `MAIN`-world script injection without explicit review and documentation.
- Keep opt-in modules (`blocker`, `mediaMonitor`, `siteModules`, `DNR tracking/HTTPS`)
  disabled by default (`enabled: false`).
- Preserve the original-download safety invariant and explicit encryption/DRM refusal.
- Keep `public/THIRD-PARTY-NOTICES.txt` and `docs/dependency-licenses.json` synchronized
  whenever dependencies change, honoring GPLv2+ rules for `@ffmpeg/core`.

## Verification

Run verification suites sequentially (several bind dedicated localhost fixture ports):

- `npm run check`: ESLint, Prettier, Vitest (`32` files / `185` tests), TypeScript, and Vite build
- `npm run test:preview`: Chromium UI preview, dark/light themes, and mobile overflow checks
- `npm run test:e2e`: Full MV3 extension Playwright suite against `dist/`
- `npm run test:engine-browser`: Chromium worker, OPFS, 500 MiB transfer, DOM cosmetics, site modules, and PDF tests
- `npm run test:memory`: 500 MiB streaming memory ceiling verification
- `npm run package`: Build unpacked `dist/` and `artifacts/pageforge-extension.zip`

## Pull requests and issues

Describe the problem, exact behavior changes, verified commands/outputs, permissions or
privacy impact, and browser/OS versions tested. Do not attach private URLs, cookies,
credentials, or personal browser profile paths. Report suspected vulnerabilities through
[SECURITY.md](SECURITY.md) rather than public issues.
