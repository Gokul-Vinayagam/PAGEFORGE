# Third-party software and existing notices

The proprietary [PageForge notice](../LICENSE) applies only where no separate license
governs the material. It does not relicense dependencies, revoke existing grants or
claim authorship of upstream work.

## Inventory

The supplied lockfile has **223 non-root package entries**. Its recorded licenses
are: 175 MIT, 19 Apache-2.0, 12 MPL-2.0, 6 BSD-2-Clause, 6 ISC, 2 BSD-3-Clause,
2 BlueOak-1.0.0 and 1 GPL-2.0-or-later. The counts include development and optional
packages; they are not a list of everything that reaches a browser bundle.

- [Full lockfile inventory](dependency-licenses.json)
- [Preserved component notices and GPL text](../public/THIRD-PARTY-NOTICES.txt)
- [Exact package versions](../package-lock.json)

React, CodeMirror, Lezer and Noble hashes are among the MIT runtime dependencies.
`@ffmpeg/ffmpeg` and `@ffmpeg/util` have their own MIT wrapper licenses; these do not
change the GPL status of `@ffmpeg/core@0.12.10`.

The original `src/blocker/bundled.ts` comment says “MIT, same license as this
project.” It has not been removed, overwritten or retroactively made proprietary.
The historical proposal was explicitly not adopted repository-wide, but the scope
and effect of any prior grant—including that comment—need review before claiming
exclusive proprietary rights over all historical material. The new notice does not
withdraw rights that were already granted.

## Distribution review

Preserve license and copyright notices for redistributed MIT/BSD/ISC components.
Review Apache NOTICE requirements, MPL covered-file source obligations and the actual
terms of every shipped component when distributing binaries, vendored code or toolchains.
Lockfile metadata alone is not a complete compliance review.

FFmpeg is the current blocker: the supplied audit identifies FFmpeg 5.1.4 and GPL
codec components in the WASM build. The complete corresponding source, exact library
revisions and build scripts have not been assembled or verified here. The relationship
between PageForge and the integrated GPL work requires qualified review before relying
on an all-rights-reserved combined distribution. Merely adding a notice or moving the
WASM file does not resolve this question.

[FFmpeg findings and the current launch addendum](FFMPEG-LICENSING.md).

The source review ZIP excludes `node_modules`, `dist`, WASM binaries, compiled ZIPs,
browser profiles and caches. Dependencies remain declared for reproducibility;
`npm ci` downloads them and `npm run build` copies FFmpeg into local output.
No third-party code or graphics were added for the repository presentation.

## Primary references

- [FFmpeg legal information](https://ffmpeg.org/legal.html)
- [GNU GPL v2](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html)
- [GitHub licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)

This is a technical inventory and publication hold, not a legal opinion or a promise
that proprietary terms are compatible with every possible distribution.
