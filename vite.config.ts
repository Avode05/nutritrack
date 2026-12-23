import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// GitHub Pages pubblica in /<repository>/: il workflow passa BASE_PATH.
const base = process.env.BASE_PATH ?? '/'
// Un tag meta, perché GitHub Pages non consente intestazioni proprie. Solo nella build: in sviluppo Vite usa script inline.
const CSP = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "font-src 'self'", "media-src 'self' blob:", "manifest-src 'self'", "worker-src 'self'",
  "connect-src 'self' https://world.openfoodfacts.org https://search.openfoodfacts.org https://huggingface.co https://*.hf.co", "base-uri 'none'", "form-action 'none'",
].join('; ')

export default defineConfig({
  base,
  plugins: [
    react(), tailwindcss(),
    { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
    VitePWA({
      registerType: 'prompt', injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      workbox: {
        // Solo file pubblici dell'app. Nessuna cache delle risposte di Open Food Facts: rivelerebbe in chiaro cosa cerchi.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}', '**/zxing_reader*.wasm'], globIgnores: ['**/ort*'],
        maximumFileSizeToCacheInBytes: 3e6, cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'NutriTrack', short_name: 'NutriTrack', description: 'Diario alimentare personale, privato e cifrato', lang: 'it', display: 'standalone', orientation: 'any',
        start_url: '.', scope: '.', theme_color: '#100b13', background_color: '#100b13',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Diario', url: '#/diario' }, { name: 'Digiuno', url: '#/digiuno' }],
      },
    }),
  ],
  test: { include: ['tests/*.test.{ts,tsx}'], environment: 'jsdom', setupFiles: 'tests/setup.ts' },
})
