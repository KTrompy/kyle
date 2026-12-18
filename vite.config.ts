import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['icon.svg'],
    manifest: {
      name: 'Kyle', short_name: 'Kyle', description: 'Daily dashboard: training, uni, tasks, habits',
      theme_color: '#1e1e1f', background_color: '#1e1e1f', display: 'standalone', start_url: '/',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    },
    workbox: { importScripts: ['push-sw.js'], navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,png}'], cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true }
  })]
})
