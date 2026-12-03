import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The Playwright stack (apps/web/playwright.config.ts) points the proxy at its own API on another port.
const API_TARGET = process.env['VITE_API_PROXY_TARGET'] ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true, ws: true },
      '/socket.io': { target: API_TARGET, changeOrigin: true, ws: true },
    },
  },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // The object form of manualChunks made vendor <-> antd import each other (shared helpers
        // landed in antd), so React was undefined at load and the built app rendered blank. Only the
        // heavy UI kits get their own chunk; Rollup places React and shared helpers acyclically.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](\.pnpm[\\/][^\\/]*[\\/]node_modules[\\/])?echarts/.test(id))
            return 'echarts';
          return undefined;
        },
      },
    },
  },
});
