import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Build stamp (house standard): CI sha, then local git, then 'local'.
function buildSha(): string {
  const fromCi = process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA
  if (fromCi) return fromCi
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'local'
  }
}

// Jumbuck's first addresses. Chrome and Edge 149+ move an install from one to
// the new address once the old one allows it (worker/routes.ts serves its
// /.well-known/web-app-origin-association). Dev and production share this
// build, so both are named; each old address allows only its own successor.
// Spread in, because the plugin's manifest type has no field for it yet.
const MIGRATE_FROM = {
  migrate_from: [{ id: 'https://jball.amhazinggames.com/' }, { id: 'https://jball-dev.amhazinggames.com/' }],
}

export default defineConfig({
  define: {
    __BUILD_SHA__: JSON.stringify(buildSha()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered from main.tsx (virtual:pwa-register), so there is no
      // inline script and the CSP keeps script-src 'self'.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'amhazing-mark-web.svg', 'amhazing-mark-dark-web.svg'],
      manifest: {
        name: 'Jumbuck: pen the mob',
        short_name: 'Jumbuck',
        description: 'Fence off the paddock while the mob bounces around it. Claim three quarters of the paddock to clear each level.',
        lang: 'en-AU',
        theme_color: '#2f5d27',
        background_color: '#2f5d27',
        display: 'standalone',
        orientation: 'any',
        id: '/',
        start_url: '/',
        categories: ['games'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        ...MIGRATE_FROM,
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/robots\.txt$/, /^\/\.well-known\//],
        cleanupOutdatedCaches: true,
        // The plugin only turns these on for autoUpdate when it injects the
        // registration itself; we register from main.tsx, so set them here or a
        // new build waits until every tab is closed (src/lib/update.ts reloads).
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    // During `vite dev`, proxy the API to a locally running Worker (`npm run worker:dev`, port 8787).
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true } },
  },
})
