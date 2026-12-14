> **Launch review note:** The images and capture record below were supplied in the
> uploaded project; this presentation task inspected them but did not repeat that
> Chrome session. Referenced `evidence/` JSON files are absent from the uploaded
> tracked repository. No Page Editor action screenshot or recorded download/media
> demo was supplied. The README uses the actual available screens and links to
> reproducible walkthroughs rather than fabricating missing evidence.

# Screenshot evidence record (`v0.5.0`)

Real screenshots in `docs/screenshots/` were captured from the unpacked production
`dist/` v0.5.0 build running in an isolated disposable Chrome `158.0.8127.108` profile
(`--user-data-dir` separated from personal profiles) on **2026-12-13 (Asia/Kolkata)**:

- `docs/screenshots/downloads.png`: Downloads workspace (`downloads.html`), default state (`Origins: []`, no auto-grants).
- `docs/screenshots/blocker.png`: Blocker workspace (`blocker.html`), live worker filter parser diagnostics on fixture rule `||ads.example^$redirect=noop.js`.
- `docs/screenshots/scripts.png`: Scripts & CSS workspace (`scripts.html`), lazy-loaded CodeMirror 6 + `USER_SCRIPT` world guidance banner.
- `docs/screenshots/media.png`: Media & Streams workspace (`media.html`), observational monitor OFF by default and manifest inspector ready for clear HLS/DASH remuxing.
- `docs/screenshots/tools.png`: Power Tools (`tools.html`), tracking URL cleaner (`https://shop.example/p?id=42`), opt-in DNR rules, and live dynamic per-site User-Agent DNR rule (`ua-verify.example`).

Parallel isolated Chrome `158.0.8127.108` and Edge `159.0.4402.55` verification JSON
logs and per-browser UI captures are stored in the acceptance evidence folder under
`evidence/Chrome/`, `evidence/Edge/`, and `evidence/Reports/`.
