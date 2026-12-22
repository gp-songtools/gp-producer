import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Production-only CSP: the dev server needs inline scripts and a websocket for HMR.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  "frame-src https://accounts.google.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: https://*.runpod.ai https://*.runpod.io https://*.fal.media",
  "font-src 'self'",
  "connect-src 'self' https://api.anthropic.com https://generativelanguage.googleapis.com https://cloudflareinsights.com https://www.googleapis.com https://api.github.com https://api.runpod.ai https://*.runpod.ai https://*.runpod.io https://*.workers.dev https://queue.fal.run https://*.fal.media https://accounts.google.com http://127.0.0.1:8791",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

const cspPlugin = (): Plugin => ({
  name: 'prod-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
});

// VITE_BASE is set by the Pages workflow to "/<repo-name>/". Defaults to "/" for local dev and custom domains.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss(), cspPlugin()],
  // The commit the app was built from (GitHub Actions sets GITHUB_SHA), shown in the footer so a stale page is easy to spot.
  define: { __APP_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'local').slice(0, 7)) },
  test: { environment: 'node', setupFiles: ['./src/test-setup.ts'], exclude: ['node_modules/**', 'dist/**', 'e2e/**'] },
});
