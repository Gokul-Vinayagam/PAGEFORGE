# Local feature walkthroughs

For the owner and authorized evaluators. Use a disposable profile and synthetic
fixtures; these are instructions, not claims that a new demonstration was recorded.
Keep the existing acceptance criteria and record real results separately.

## Downloads

Start `npm run fixtures:range` in a dedicated terminal. Add
`http://127.0.0.1:4180/file?size=8388608&mode=slow&key=showcase` in Downloads, grant
localhost and choose four connections. Select SHA-256. Pause while bytes are moving,
resume, wait for completion and use the visible folder-export control. Never stage
an apparent completed download for a screenshot before it actually completes.

## Page editing

Open the local fixture page at `http://127.0.0.1:4180/fixture-page`. Use PageForge's
toolbar Page Editor picker, select a nonessential element and inspect its match count.
Preview a color or font-size change. Save only to the fixture origin, reload and use
Undo to restore it. Do not use a login, payment page or personal account for the demo.
No action screenshot of this flow was supplied; capture one only after observing it.

## Media

Open Media with monitoring still off. A useful safe first demonstration is the
explicit opt-in control and manifest inspector. For actual remux behavior, use the
existing local fixtures in `tests/e2e/phase5-media-tools.spec.ts` and run
`npm run test:e2e` with full extension-capable Chromium. Do not substitute a protected
commercial stream, record a fake completed remux, or distribute its FFmpeg binary.

## Power tools

Paste `https://shop.example/p?id=42&utm_source=demo&fbclid=demo` into the URL cleaner
and activate Clean URLs. The meaningful `id=42` should remain while tracking fields
are removed. For video/capture/tab behavior, follow the local fixture tests and
acceptance instructions; do not imply one screenshot proves those APIs work.

## Capture protocol

Use only local fixture data. Record commit, version, browser/OS, profile label,
permissions and exact steps. Preserve raw screenshots, label previews accurately,
and keep page errors / blocked native dialogs in the evidence. Do not capture
credentials, normal profiles or private URLs. See [the existing screenshot record](SCREENSHOTS.md).
