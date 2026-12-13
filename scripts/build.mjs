import { build } from 'vite';
import { resolve } from 'node:path';

await build();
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
