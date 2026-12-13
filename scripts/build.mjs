import { build } from 'vite';
import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

await build();
await mkdir(resolve('dist/ffmpeg'), { recursive: true });
await copyFile(
  resolve('node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js'),
  resolve('dist/ffmpeg/ffmpeg-core.js'),
);
await copyFile(
  resolve('node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm'),
  resolve('dist/ffmpeg/ffmpeg-core.wasm'),
);
// executeScript files are classic scripts, so emit one self-contained IIFE (no imports).
await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/content/index.ts'),
      name: 'PageForgeContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
});

await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/blocker/page/index.ts'),
      name: 'PageForgeBlocker',
      formats: ['iife'],
      fileName: () => 'blocker-content.js',
    },
  },
});

await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/editor/page/index.ts'),
      name: 'PageForgeEditor',
      formats: ['iife'],
      fileName: () => 'editor-content.js',
    },
  },
});

await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/oneclick/page.ts'),
      name: 'PageForgeTools',
      formats: ['iife'],
      fileName: () => 'tools-content.js',
    },
  },
});

await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/modules/page.ts'),
      name: 'PageForgeModules',
      formats: ['iife'],
      fileName: () => 'modules-content.js',
    },
  },
});

await build({
  configFile: false,
  publicDir: false,
  build: {
    emptyOutDir: false,
    target: 'chrome120',
    lib: {
      entry: resolve('src/powertools/page.ts'),
      name: 'PageForgePowerTools',
      formats: ['iife'],
      fileName: () => 'powertools-content.js',
    },
  },
});
