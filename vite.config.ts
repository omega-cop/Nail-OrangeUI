
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';
import { getDevFirebaseOptions, getProdFirebaseOptions, getStagingOrigin, PROD_BUILD_MODE } from './lib/firebaseConfig.ts';

const iphonePort = 3443;
const iphoneDevPort = 3002;
const prodWebApiKeySha256 = 'c4c63664ea7f221b34b2999347040d261503fc6ea67b0d0554954b47a2eba519';

const labPath = '/__nail_pwa_lab.json';
const labEvents = new Set(['install-start', 'installed', 'install-redundant', 'activate-start', 'controller-seen', 'blocked-unresponsive', 'blocked-busy']);

const pwaIconPrefix = 'pwa-brand-v1';
const stagingIconPrefix = 'pwa-dev-brand-v1';
const stagingIconVariants = ['192x192', '512x512', 'maskable-512x512', 'apple-180x180'] as const;

function pwaRelease(buildId: string, workerFile: string, iphone: boolean, staging: boolean, pushEnabled: boolean): Plugin {
  return {
    name: 'nail-pwa-release',
    generateBundle() {
      const coordinator = readFileSync(new URL('./lib/pwa-update-worker.js', import.meta.url), 'utf8');
      const push = pushEnabled ? readFileSync(new URL('./lib/pwa-push-dev.js', import.meta.url), 'utf8') : '';
      this.emitFile({ type: 'asset', fileName: workerFile,
        source: `self.nailPwaBuildId = ${JSON.stringify(buildId)};\nself.nailPwaLab = ${iphone};\n${coordinator}\n${push}` });
      if (staging) {
        for (const variant of stagingIconVariants) {
          const fileName = `${stagingIconPrefix}-${variant}.png`;
          this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(`./assets/staging/${fileName}`, import.meta.url)) });
        }
      }
    },
    transformIndexHtml(html) {
      if (!staging) return html;
      return html.replace('<title>Hóa Đơn Nail Spa</title>', '<title>Nail Spa DEV</title>')
        .replace('name="apple-mobile-web-app-title" content="Nail Spa"', 'name="apple-mobile-web-app-title" content="Nail Spa DEV"')
        .replace(`href="/${pwaIconPrefix}-apple-180x180.png"`, `href="/${stagingIconPrefix}-apple-180x180.png"`)
        .replace('<div id="root"></div>', '<div id="root"><p class="p-6">Nail Spa DEV · Đang mở ứng dụng. Nếu màn hình không tải, kiểm tra lại địa chỉ Staging.</p></div>');
    },
    configurePreviewServer(server) {
      const events: Array<{ at: string; kind: string; build?: string; resource?: string; status?: number; device: string }> = [];
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const { pathname } = url;
        const record = (event: Omit<(typeof events)[number], 'at' | 'device'>) => {
          events.push({ at: new Date().toISOString(), device: /iPhone|iPad/.test(req.headers['user-agent'] ?? '') ? 'iOS' : 'other', ...event });
          if (events.length > 200) events.shift();
        };
        if (iphone && pathname === labPath) {
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          if (req.method === 'GET') return res.end(JSON.stringify(events, null, 2));
          const kind = url.searchParams.get('event') ?? '';
          const build = url.searchParams.get('build') ?? '';
          if (req.method === 'POST' && labEvents.has(kind) && /^[a-z0-9]+-[a-f0-9]{6}$/.test(build)) {
            record({ kind, build });
            res.statusCode = 204;
          } else {
            res.statusCode = 400;
          }
          return res.end();
        }
        const hashed = /^\/(?:assets\/[^/]+-[\w-]{8}\.[\w]+|pwa-update-[\w-]+\.js|workbox-[a-f\d]+\.js)$/.test(pathname);
        if (iphone && (pathname === '/sw.js' || hashed) && (req.method === 'GET' || req.method === 'HEAD')) {
          res.on('finish', () => record({ kind: 'asset-request', resource: pathname, status: res.statusCode }));
        }
        const mutable = /^\/(?:sw\.js|registerSW\.js|manifest\.webmanifest|index\.html)?$/.test(pathname);
        if (mutable) res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        else if (hashed) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        if (pathname === '/') {
          const writeHead = res.writeHead;
          res.writeHead = function (...args) {
            if (args[0] === 200 || args[0] === 304) res.setHeader('Cache-Control', 'no-cache, must-revalidate');
            return Reflect.apply(writeHead, res, args);
          } as typeof res.writeHead;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
    const root = process.cwd();
    const buildId = command === 'build'
      ? Date.now().toString(36) + '-' + randomBytes(3).toString('hex')
      : 'dev';
    const workerFile = `pwa-update-${buildId}.js`;
    const staging = mode === 'staging';
    const production = mode === PROD_BUILD_MODE;
    const stagingOrigin = staging ? getStagingOrigin(loadEnv(mode, root, 'NAIL_STAGING_').NAIL_STAGING_ORIGIN) : '';
    const pushConfig = staging ? loadEnv(mode, root, 'NAIL_PUSH_DEV_') : {};
    // A leftover Worker URL is insufficient to enable experimental Push in a release.
    const pushOrigin = pushConfig.NAIL_PUSH_DEV_ENABLED === '1' ? pushConfig.NAIL_PUSH_DEV_ORIGIN?.trim() || '' : '';
    if (pushOrigin && (stagingOrigin !== 'https://nail--dev.web.app'
      || !/^https:\/\/nail-orangeui-push-dev\.[a-z0-9-]+\.workers\.dev$/.test(pushOrigin))) {
      throw new Error('NAIL_PUSH_DEV_ORIGIN must point to the DEV Worker on workers.dev.');
    }
    if ((staging || production) && (command === 'serve' && !isPreview || loadEnv(mode, root, 'VITE_DATA_SOURCE').VITE_DATA_SOURCE?.trim())) {
      throw new Error('Staging và Production yêu cầu build và VITE_DATA_SOURCE để trống.');
    }
    const prodFirebaseOptions = production ? getProdFirebaseOptions(loadEnv(mode, root, 'NAIL_PROD_')) : null;
    if (prodFirebaseOptions && createHash('sha256').update(prodFirebaseOptions.apiKey).digest('hex') !== prodWebApiKeySha256) {
      throw new Error('NAIL_PROD_API_KEY does not match the approved Firebase Production Web App.');
    }
    const iconPrefix = staging ? stagingIconPrefix : pwaIconPrefix;
    const iphone = mode === 'iphone-emulator';
    const iphoneHost = process.env.NAIL_IPHONE_HOST ?? '';
    const iphoneDev = iphone && command === 'serve' && !isPreview;
    if (iphone) {
      if (!isIPv4(iphoneHost) ||
        !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(iphoneHost)) {
        throw new Error('iphone-emulator yêu cầu NAIL_IPHONE_HOST là IPv4 nội bộ.');
      }
    }
    const cloudFirebaseOptions = prodFirebaseOptions ?? (iphone ? null : getDevFirebaseOptions(loadEnv(mode, root, 'VITE_FIREBASE_')));

    const iphoneConnection = iphone && command === 'serve' ? {
      host: iphoneHost,
      strictPort: true,
      https: {
        cert: readFileSync(process.env.NAIL_IPHONE_TLS_CERT ?? ''),
        key: readFileSync(process.env.NAIL_IPHONE_TLS_KEY ?? ''),
      },
      proxy: {
        '^/(identitytoolkit|securetoken)\\.googleapis\\.com/': { target: 'http://127.0.0.1:9099', changeOrigin: true },
        '^/(v1/projects/demo-nail-orangeui/|google\\.firestore\\.v1\\.Firestore/)': {
          target: 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    } : undefined;

    const preview = iphoneConnection && isPreview ? {
      ...iphoneConnection,
      port: iphonePort,
      headers: {
        'Content-Security-Policy': [
          "default-src 'self'",
          "connect-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self' data:",
          "img-src 'self' data: blob:",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; '),
      },
    } : undefined;

    return {
      define: {
        __NAIL_PUSH_DEV_ORIGIN__: JSON.stringify(pushOrigin),
        __IPHONE_EMULATOR_ORIGIN__: JSON.stringify(iphone ? `https://${iphoneHost}:${iphoneDev ? iphoneDevPort : iphonePort}` : ''),
        __NAIL_PROD_BUILD__: JSON.stringify(production),
        __STAGING_ORIGIN__: JSON.stringify(stagingOrigin),
        __CLOUD_FIREBASE_OPTIONS__: JSON.stringify(cloudFirebaseOptions),
        __PWA_BUILD_ID__: JSON.stringify(buildId),
      },
      build: iphone ? { outDir: 'dist-iphone' } : production ? { outDir: 'dist-prod' } : undefined,
      preview,
      server: iphoneDev ? { ...iphoneConnection, port: iphoneDevPort } : {
        port: 3000,
        host: 'localhost',
      },
      plugins: [
        react(),
        pwaRelease(buildId, workerFile, iphone, staging, Boolean(pushOrigin)),
        VitePWA({
          registerType: 'prompt',
          injectRegister: false,
          includeManifestIcons: false,
          manifest: {
            name: staging ? 'Nail Spa DEV · Staging' : 'Hóa Đơn Nail Spa Pro',
            short_name: staging ? 'Nail Spa DEV' : 'Nail Spa',
            ...(staging ? { id: '/?env=staging' } : {}),
            description: 'Quản lý doanh thu Nail Spa chuyên nghiệp',
            theme_color: '#850C0E',
            background_color: '#F6F5FB',
            display: 'standalone',
            orientation: 'portrait',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: `${iconPrefix}-192x192.png`,
                sizes: '192x192',
                type: 'image/png'
              },
              {
                src: `${iconPrefix}-512x512.png`,
                sizes: '512x512',
                type: 'image/png'
              },
              {
                src: `${iconPrefix}-maskable-512x512.png`,
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable'
              }
            ]
          },
          workbox: {
             ...(staging ? { cacheId: 'nail-staging' } : {}),
             globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', '**/cashier-success-*.mp3'],
             globIgnores: ['**/pwa-update-*.js'],
             importScripts: [workerFile],
             clientsClaim: true,
             navigateFallbackDenylist: [/^\/(?:__\/auth\/|identitytoolkit\.googleapis\.com\/|securetoken\.googleapis\.com\/|google\.firestore\.v1\.Firestore\/|v1\/projects\/)/, /^\/__nail_pwa_lab\.json$/],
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
