> **Current launch addendum — 2026-12-13.** The owner has selected proprietary,
> all-rights-reserved terms for original PageForge material. The historical MIT/split
> recommendations below are not approved implementation plans or legal clearance.
> No runtime changes or binary release are authorized. Complete corresponding source
> has not been supplied or verified here. Whether the integrated application and GPL
> component form a combined work, and which source/license obligations result, requires
> qualified legal review. Source-only packaging, `-c copy`, a worker boundary or an
> alternate build is not by itself a legal determination. Both the source publication
> decision and any future binary distribution require explicit owner approval after
> this review. See [current release gates](RELEASING.md).
>
> Primary technical/legal references: [FFmpeg legal information](https://ffmpeg.org/legal.html)
> and [GNU GPL v2](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html).

# `@ffmpeg/core@0.12.10` Forensic Binary & Licensing Audit

**Status:** Review required before public binary distribution (`pageforge-extension.zip`) or Chrome/Edge store submission.
**Scope note:** This technical compliance audit records observed package and WASM binary evidence; it does not modify any license grant or substitute for formal legal counsel.

## 1. Exact Package & Binary Findings

Inspection of `node_modules/@ffmpeg/core@0.12.10`:

- **Tarball contents:** `package.json` (`license: "GPL-2.0-or-later"`, author Jerome Wu, homepage `https://github.com/ffmpegwasm/ffmpeg.wasm#readme`), `dist/esm/ffmpeg-core.js` (`111,804` bytes), `dist/esm/ffmpeg-core.wasm` (`32,232,419` bytes), and `dist/umd/` equivalents.
- **Missing upstream `LICENSE` text:** No `LICENSE` or `COPYING` text file is included inside the `@ffmpeg/core@0.12.10` npm package tarball.
- **Runtime usage in PageForge (`src/media/remux-worker.ts`):** `scripts/build.mjs` copies `dist/esm/ffmpeg-core.js` and `dist/esm/ffmpeg-core.wasm` into `dist/ffmpeg/`. `src/` never imports `@ffmpeg/ffmpeg` or `@ffmpeg/util`; `remux-worker.ts` dynamically loads `/ffmpeg/ffmpeg-core.js` inside a dedicated Web Worker only when a user invokes local HLS/DASH remuxing, passing `-c copy` container-remux commands only (no transcoding).
- **Embedded strings inside `ffmpeg-core.wasm` (`32,232,419` bytes):**
  - Embedded version banner: `version 5.1.4` (`Copyright (c) %d-%d the FFmpeg developers`)
  - Embedded license notice: _"and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation; either version 2 of the License, or (at your option) any later version."_
  - Embedded FFmpeg configure flags:
    `--target-os=none --arch=x86_32 --enable-cross-compile --disable-asm --disable-stripping --disable-programs --disable-doc --disable-debug --disable-runtime-cpudetect --disable-autodetect --nm=emnm --ar=emar --ranlib=emar --cc=emcc --cxx=em++ --objcc=emcc --dep-cc=emcc --extra-cflags='-I/opt/include -O3 -msimd128' --extra-cxxflags='-I/opt/include -O3 -msimd128' --disable-pthreads --disable-w32threads --disable-os2threads --enable-gpl --enable-libx264 --enable-libx265 --enable-libvpx --enable-libmp3lame --enable-libtheora --enable-libvorbis --enable-libopus --enable-zlib --enable-libwebp --enable-libfreetype --enable-libfribidi --enable-libass --enable-libzimg`

## 2. Applicable GPL / LGPL Legal Obligations

1. **Full GPLv2+ applies to the binary (not just LGPL):** Even though FFmpeg's base codebase is LGPLv2.1+, `@ffmpeg/core@0.12.10` is compiled with `--enable-gpl` and includes GPLv2+ codecs **`libx264`** and **`libx265`**. Under GNU GPL v2.0, linking those modules makes the entire compiled `ffmpeg-core.wasm` binary subject to **GPL-2.0-or-later**.
2. **GPLv2 Section 1 (License Text):** Every distributed binary copy must be accompanied by a verbatim copy of the GNU GPL v2.0 license text (now added cleanly to `public/THIRD-PARTY-NOTICES.txt` / `dist/THIRD-PARTY-NOTICES.txt`).
3. **GPLv2 Section 3 (Corresponding Source):** Anyone distributing the compiled `ffmpeg-core.wasm` / `ffmpeg-core.js` binaries (for example, inside `pageforge-extension.zip` on GitHub Releases or an extension store) **must** comply with Section 3(a) or 3(b) — e.g., accompanying or hosting from the same release location the complete machine-readable corresponding source code and build scripts for `@ffmpeg/core@0.12.10`, FFmpeg `5.1.4`, `x264`, `x265`, and every enabled sub-library at exact compiled revisions. Simply relying on `"license": "GPL-2.0-or-later"` in `package.json` or linking to npm is **not** sufficient under GPLv2 Section 3(a)/(b) for binary redistribution.
4. **Source vs Binary Boundary:**
   - **Git repository / `pageforge-source.zip`:** Does **not** contain `node_modules/` or `dist/ffmpeg/`. PageForge's own source files do not embed GPL source code, so source publication remains separable from the compiled WASM binary.
   - **Bundled `pageforge-extension.zip` (`11.0 MiB` compressed):** Contains `dist/ffmpeg/ffmpeg-core.wasm` and triggers GPLv2+ binary redistribution obligations on the distributor.

## 3. Recommended Legally Defensible Distribution Strategy

Before Astra publishes a public binary release or submits to Chrome Web Store / Microsoft Edge Add-ons, choose **one** of these compliant paths:

- **Option A — Dual-Distribution Split (Recommended for Stores + MIT Core):**
  - Keep PageForge source code cleanly MIT (once copyright holder is confirmed).
  - Publish the store-ready extension bundle **without** the 32.2 MiB GPL `dist/ffmpeg/` binary (preserving Stream Monitor, HLS/DASH manifest inspection, DRM refusal, segmented downloader, and optional local native helper routing), **and** treat bundled local WASM remuxing as an unpacked developer build or separate GPLv2+-compliant package.
- **Option B — Custom LGPL-2.1-Only `-c copy` WASM Core (Best long-term all-in-one bundle):**
  - Since `src/media/remux-worker.ts` executes **only `-c copy` container remuxing** (`mpegts` / `fmp4` -> `mp4` / `m4a`) with zero re-encoding, rebuild a custom `ffmpeg-core.wasm` compiled cleanly with `--disable-gpl --disable-encoders` (omitting `libx264`, `libx265`, `libxvid`, etc., enabling only container demuxers/muxers/bitstream filters `mpegts`, `mov`, `mp4`, `aac_adtstoasc`). That eliminates GPL copyleft propagation, shrinks the WASM payload from ~32 MiB to a few megabytes, and satisfies LGPLv2.1 notice + replaceable-WASM requirements cleanly alongside an LGPL source tarball.
- **Option C — Full GPLv2+ Binary Release (`pageforge-extension.zip` as-built):**
  - Publish the existing `pageforge-extension.zip` explicitly under GPL-2.0-or-later (noting combined-work licensing if applicable to the packaged archive) **together with** the complete corresponding-source tarball for `ffmpeg.wasm-core@0.12.10` and all built C dependencies uploaded to the exact same GitHub Release page (`Section 3(a)`). Note: Chrome Web Store submissions using pure GPL binaries require compatibility review against Web Store policies.
