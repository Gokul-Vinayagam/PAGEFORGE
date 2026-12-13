import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Extension pages share locally bundled React; the content script is built separately.
export default defineConfig({
  base: './',
  build: {
    target: 'chrome120',
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: resolve('popup.html'),
        options: resolve('options.html'),
        downloads: resolve('downloads.html'),
        blocker: resolve('blocker.html'),
        editor: resolve('editor.html'),
        scripts: resolve('scripts.html'),
        media: resolve('media.html'),
        tools: resolve('tools.html'),
        offscreen: resolve('offscreen.html'),
        background: resolve('src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
