import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'robots.txt', 'apple-touch-icon.png'],
      manifest: {
        name: 'Byline IT Scanner',
        short_name: 'IT Scanner',
        description: 'QR Code Scanner for Byline IT Management System',
        theme_color: '#D32F2F',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/scanner/',
        start_url: '/scanner/',
        icons: [
          {
            src: '/scanner/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/scanner/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/scanner/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\..*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5, // 5 minutes
              },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5175,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'qr-vendor': ['html5-qrcode'],
        },
      },
    },
  },
});
