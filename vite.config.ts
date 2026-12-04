import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const demo = (f: string) => fileURLToPath(new URL(`./src/demo/${f}`, import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  // Ruta relativa: la demo funciona en cualquier subcarpeta (GitHub Pages, Vercel, Netlify…)
  base: './',
  resolve: {
    // DEMO: Firebase no se usa. Estos alias apuntan a implementaciones en memoria (src/demo)
    // para que el resto del código de la app funcione sin cambios y sin servidor.
    alias: {
      'firebase/firestore': demo('firestore.ts'),
      'firebase/auth': demo('auth.ts'),
      'firebase/storage': demo('storage.ts'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Charting library is large (~200 KB) — load only on sales/dashboard
          'recharts':           ['recharts'],
          // PDF export only needed on Sales page
          'pdf':                ['jspdf', 'jspdf-autotable'],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // El service worker nuevo toma el control en cuanto se instala, para que
      // un despliegue se vea sin quedar atrapado en la versión cacheada.
      workbox: { skipWaiting: true, clientsClaim: true, cleanupOutdatedCaches: true },
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'MyBurgers POS (Demo)',
        short_name: 'MyBurgers',
        description: 'Demo de punto de venta y gestión de restaurante',
        theme_color: '#ee6c2b',
        background_color: '#221610',
        display: 'standalone',
        orientation: 'any',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
