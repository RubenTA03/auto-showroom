import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Same policy as the Express header (server/src/app.js), as a <meta> tag so the static demo, served by
// any plain file server, is protected too. Only added to the build: the dev server injects inline code
// for hot reload, which this policy would block. frame-ancestors is left out because browsers ignore
// it (and warn) inside <meta>; the Express header still sends it.
const CSP_META = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https://tile.openstreetmap.org",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const cspMeta = () => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP_META }, injectTo: 'head-prepend' }],
});

export default defineConfig({
  plugins: [react(), cspMeta()],
  base: './', // relative asset paths: the build works from any folder (static portfolio demo, file server...)
  server: {
    port: 5190,
    proxy: { '/api': 'http://localhost:3020' }, // during development, API calls go to the Express server
    fs: { allow: ['..'] }, // the client imports ../shared (rules and service shared with the server)
  },
  build: {
    // three.js is only in the exploded-view schematic lazy chunk (about 545 KB minified, ~140 KB gzip), loaded when the
    // visitor opens it; the entry chunk stays far below this
    chunkSizeWarningLimit: 700,
  },
});
