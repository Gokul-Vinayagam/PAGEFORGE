> **Historical proposal — superseded, never adopted repository-wide.** The owner now directs an all-rights-reserved notice for original PageForge material. See [LICENSE](../LICENSE) and [third-party exceptions](THIRD-PARTY.md). The proposal below is retained as history, not current licensing instructions.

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

The v0.5.0 lockfile declares **26 runtime entries** across React, Noble hashes, CodeMirror 6 + Lezer CSS/JS parsers, and local FFmpeg WASM packages (`25 MIT` + `1 GPL-2.0-or-later` `@ffmpeg/core@0.12.10`). At runtime inside `dist/`, PageForge bundles the MIT JS packages and copies `ffmpeg-core.js` + `ffmpeg-core.wasm` from `@ffmpeg/core@0.12.10`.

Forensic binary inspection ([FFMPEG-LICENSING.md](FFMPEG-LICENSING.md)) confirms that `ffmpeg-core.wasm` (`32,232,419` bytes, FFmpeg `5.1.4`) was compiled with `--enable-gpl --enable-libx264 --enable-libx265`, triggering **GNU GPL v2.0+** license obligations when distributing compiled extension ZIPs containing `dist/ffmpeg/`:

- The source repository and `pageforge-source.zip` do **not** ship compiled WASM binaries.
- Verbatim **GNU GPL v2.0** text and exact FFmpeg build provenance have been added to [THIRD-PARTY-NOTICES.txt](../public/THIRD-PARTY-NOTICES.txt) because `@ffmpeg/core@0.12.10` omitted a standalone `LICENSE` file in npm.
- Distributing `pageforge-extension.zip` publicly still requires Section 3 Corresponding Source compliance (or adopting Dual-Distribution / a custom LGPLv2.1 `-c copy` WASM build as detailed in [FFMPEG-LICENSING.md](FFMPEG-LICENSING.md)).

The cleaned [lockfile metadata inventory](dependency-licenses.json) covers **223**
entries: **175** `MIT`, **19** `Apache-2.0`, **12** `MPL-2.0`, **6** `BSD-2-Clause`,
**6** `ISC`, **2** `BSD-3-Clause`, **2** `BlueOak-1.0.0`, and **1** `GPL-2.0-or-later`.
None lacks a license field.
when redistributing tool binaries, copied helper code or node_modules. Source archives
exclude node_modules. Preserve each redistributed component's license and NOTICE
files, and review file/source obligations before copying code under different terms.
Do not relicense dependencies, browser binaries, filter lists or future ffmpeg assets.

The original starter-rule comment already mentions MIT; that existing notice is
preserved. It is not used to assume a confirmed repository-wide copyright holder.
Future imported filter sources need attribution/license review before bundling.
