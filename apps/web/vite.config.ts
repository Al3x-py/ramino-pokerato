import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  define: { __RAMINO_ADMIN_TEST__: JSON.stringify(process.env.ALLOW_ADMIN_TEST_MODE === 'true') },
  root: __dirname,
  publicDir: resolve(__dirname, 'public'),
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['assets/apple-touch-icon.png', 'assets/favicon-32x32.png', 'assets/card-back-royal.png', 'assets/card-back-crimson.svg'],
      manifest: {
        id: '/',
        name: 'Ramino Pokerato',
        short_name: 'Ramino',
        description: 'Ramino Pokerato con 8 aperture di poker, regola Compro!, 300 bot adattivi e multiplayer online.',
        theme_color: '#071d15',
        background_color: '#071d15',
        display: 'standalone',
        display_override: ['standalone'],
        orientation: 'landscape',
        lang: 'it',
        scope: '/',
        start_url: '/',
        categories: ['games'],
        icons: [
          {
            src: '/assets/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/assets/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/assets/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        importScripts: ['/push-sw.js'],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,webp,avif,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/(privacy|terms|delete-account)(?:[/?]|$)/, /^\/api\//, /^\/ws/],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true
      }
    })
  ],
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: 'hidden',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@sentry/')) return 'telemetry';
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '^/(privacy|terms|delete-account)': 'http://127.0.0.1:3001',
      '/api': 'http://127.0.0.1:3001',
      '/ws': {
        target: 'ws://127.0.0.1:3001',
        ws: true
      }
    }
  }
});
