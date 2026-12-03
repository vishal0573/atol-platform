import { defineConfig, externalizeDepsPlugin } from 'electron-vite';

// Main and preload are TypeScript bundles. The renderer is NOT built here: the shell loads the web
// portal from DESKTOP_APP_URL (dev server in development, the deployed portal in production).
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: 'src/main/index.ts' } } },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: 'src/preload/index.ts' } } },
  },
});
