# Proposed repository license — owner review only

**NOT ADOPTED.** This is a proposal, not a license grant for PageForge. No root
LICENSE or package license field is added. Existing source/dependency notices remain
unchanged. The owner prefers MIT but has not confirmed a copyright-holder identity.

Proposed notice: **Copyright (c) 2026 [CONFIRMED COPYRIGHT HOLDER]**.
Do not infer a legal identity from the supplied GitHub account name.

Before finalization, confirm the exact holder name and authorization to adopt this
text. Then replace only the placeholder, add the final LICENSE and package metadata
in a reviewed change, and preserve the dependency notices. Publication needs its own
explicit repository/push approval. There is no final-license badge yet.

```text
MIT License

Copyright (c) 2026 [CONFIRMED COPYRIGHT HOLDER]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Dependency review

The v0.5.0 lockfile declares **26 runtime dependencies** across React, Noble hashes, CodeMirror 6 + Lezer CSS/JS parsers, and local FFmpeg WebAssembly tooling:

- **25 runtime packages are MIT**: `@codemirror/*`, `@lezer/*`, `@marijn/find-cluster-break`, `crelt`, `style-mod`, `w3c-keyname`, `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `@ffmpeg/types`, `@noble/hashes`, `react`, `react-dom`, and `scheduler`.
- **1 runtime package is `GPL-2.0-or-later`**: `@ffmpeg/core` 0.12.10, copied as standalone worker WebAssembly assets (`dist/ffmpeg/ffmpeg-core.js` and `dist/ffmpeg/ffmpeg-core.wasm`) and dynamically loaded on user demand inside the isolated remux worker.

All installed runtime notices are collected in
[THIRD-PARTY-NOTICES.txt](../public/THIRD-PARTY-NOTICES.txt), which Vite copies into
both `dist/` and the packaged extension ZIP. **Important legal notice:** while PageForge source code is proposed for MIT licensing, distributing the bundled GPL-2.0-or-later `@ffmpeg/core` WASM binary triggers GPLv2+ distribution compliance requirements (or keeping `@ffmpeg/core` out of core store bundles / documenting corresponding source availability). Confirm legal distribution choice before public release.

The [complete lockfile metadata inventory](dependency-licenses.json) covers **223**
entries, including optional development/platform packages: **175** `MIT`, **19** `Apache-2.0`,
**12** `MPL-2.0`, **6** `BSD-2-Clause`, **6** `ISC`, **2** `BSD-3-Clause`,
**2** `BlueOak-1.0.0`, and **1** `GPL-2.0-or-later`. None lacks a license field.
when redistributing tool binaries, copied helper code or node_modules. Source archives
exclude node_modules. Preserve each redistributed component's license and NOTICE
files, and review file/source obligations before copying code under different terms.
Do not relicense dependencies, browser binaries, filter lists or future ffmpeg assets.

The original starter-rule comment already mentions MIT; that existing notice is
preserved. It is not used to assume a confirmed repository-wide copyright holder.
Future imported filter sources need attribution/license review before bundling.
