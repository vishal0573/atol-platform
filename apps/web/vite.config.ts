import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The Playwright stack (apps/web/playwright.config.ts) points the proxy at its own API on another port.
const API_TARGET = process.env['VITE_API_PROXY_TARGET'] ?? 'http://localhost:3000';

/**
 * Security headers for the built web app (doc 06 section 5, A05). Production serves the build through Nginx, which must
 * send the same set; `vite preview` sends them so the ZAP baseline (infra/security/zap-baseline.sh) scans the real policy.
 * Ant Design injects its styles at run time, hence `style-src 'unsafe-inline'`; scripts are `'self'` only.
 */
const SECURITY_HEADERS: Record<string, string> = {
  // Google Maps JS (maps view, D-77) needs its origins; see Google's "Content Security Policy guide" for Maps JS.
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io",
    'frame-src https://*.google.com',
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // Google Maps keys are restricted by HTTP referrer (ATOL-637), so the origin must still be sent
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  // no COEP: require-corp would block Google Maps tiles and the app needs no cross-origin isolation
};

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
  preview: {
    // the ZAP container reaches the host as host.docker.internal
    allowedHosts: ['localhost', '127.0.0.1', 'host.docker.internal'],
    headers: SECURITY_HEADERS,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true, ws: true },
      '/socket.io': { target: API_TARGET, changeOrigin: true, ws: true },
    },
  },
  build: {
    // Maps are written for debugging on the server but not linked from the bundles; nginx returns 404 for *.map.
    sourcemap: 'hidden',
    // antd (1.3 MB, 410 kB gzip) and pro-components (590 kB) are single library chunks that every page needs; they
    // cache across releases. The entry chunk is under the default limit; 1400 only silences these two.
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        // The object form of manualChunks made vendor <-> antd import each other (shared helpers
        // landed in antd), so React was undefined at load and the built app rendered blank. The function
        // form below only names the heavy UI kits; the dependency order is one way (pro-components -> antd,
        // icons) and Rollup places React and shared helpers acyclically.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          const pkg =
            /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]*[\\/]node_modules[\\/])?((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(
              id,
            )?.[1];
          if (!pkg) return undefined;
          if (pkg === 'echarts' || pkg === 'zrender' || pkg === 'echarts-for-react')
            return 'echarts';
          // icons must not import antd: its helper deps (colors, rc-util, classnames) live in this chunk so the
          // order stays antd -> icons (a separate home for them made antd <-> icons circular)
          if (
            pkg === '@ant-design/icons' ||
            pkg === '@ant-design/icons-svg' ||
            pkg === '@ant-design/colors' ||
            pkg === 'rc-util' ||
            pkg === 'classnames' ||
            pkg === '@babel/runtime'
          )
            return 'antd-icons';
          if (pkg.startsWith('@sentry')) return 'sentry';
          if (
            /^(react|react-dom|react-router|react-router-dom|@remix-run\/router|scheduler|axios|axios-auth-refresh|zod|react-hook-form|@hookform\/resolvers|i18next|react-i18next|zustand|socket\.io-client|socket\.io-parser|engine\.io-client|engine\.io-parser|@socket\.io\/component-emitter|@tanstack\/(react-query|query-core))$/.test(
              pkg,
            )
          )
            return 'vendor';
          if (pkg === 'libphonenumber-js') return 'phone';
          if (pkg === '@googlemaps/markerclusterer' || pkg === '@vis.gl/react-google-maps')
            return 'maps';
          if (pkg.startsWith('@ant-design/pro-')) return 'pro-components';
          if (pkg === 'antd' || pkg.startsWith('rc-') || pkg === '@ant-design/cssinjs')
            return 'antd';
          return undefined;
        },
      },
    },
  },
});
