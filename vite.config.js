import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',                     // Tauri v2 serves the bundle from a root origin
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/target/**', '**/dist/**'] },
  },
  build: {
    target: 'chrome120',         // WebView2 evergreen; no legacy transpiling
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
});
