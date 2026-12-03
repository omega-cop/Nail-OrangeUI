
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { getDevFirebaseOptions } from './lib/firebaseConfig.ts';

export default defineConfig(({ mode }) => {
    const root = process.cwd();
    getDevFirebaseOptions(loadEnv(mode, root, 'VITE_FIREBASE_'));

    return {
      server: {
        port: 3000,
        host: 'localhost',
      },
      plugins: [
        react(),
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['favicon.ico', 'pwa-512x512.png', 'masked-icon.svg'],
          manifest: {
            name: 'Hóa Đơn Nail Spa Pro',
            short_name: 'Nail Spa',
            description: 'Quản lý doanh thu Nail Spa chuyên nghiệp',
            theme_color: '#ffffff',
            background_color: '#F6F5FB',
            display: 'standalone',
            orientation: 'portrait',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: 'pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png'
              },
              {
                src: 'pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png'
              },
              {
                src: 'pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any maskable'
              }
            ]
          },
          workbox: {
             globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
             cleanupOutdatedCaches: true,
             maximumFileSizeToCacheInBytes: 5000000
          }
        })
      ],
      resolve: {
        alias: {
          '@': path.resolve(root),
        }
      }
    };
});
