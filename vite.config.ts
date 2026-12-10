import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Connect } from 'vite';
import { crawlAssets, isReleasesPath, renderSeo } from './src/seo.ts';

/**
 * The signed-in app routes by path under /app/, so every path below it that
 * is not a file gets the app's page. Production does the same in vercel.json.
 */
const appPages: Connect.NextHandleFunction = (request, _response, next) => {
  const path = request.url?.split('?')[0] ?? '';
  if (/^\/app(\/|$)/.test(path) && !/\.[a-z0-9]+$/i.test(path)) request.url = '/app/index.html';
  next();
};

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'opengym-seo',
      transformIndexHtml: {
        order: 'pre',
        handler: (html, context) => html.replace(
          '<!--seo-head-->',
          () => `<!--seo-start-->${renderSeo(isReleasesPath(context.path) ? '/releases/' : '/')}<!--seo-end-->`,
        ),
      },
      generateBundle() {
        for (const [fileName, source] of Object.entries(crawlAssets())) {
          this.emitFile({ type: 'asset', fileName, source });
        }
      },
      configurePreviewServer(server) {
        server.middlewares.use(appPages);
      },
      configureServer(server) {
        server.middlewares.use(appPages);
        server.middlewares.use((request, response, next) => {
          const path = request.url?.split('?')[0].slice(1);
          const assets = crawlAssets();
          if (!path || !(path in assets)) return next();
          response.setHeader('Content-Type', path.endsWith('.xml') ? 'application/xml; charset=utf-8' : 'text/plain; charset=utf-8');
          response.end(assets[path as keyof typeof assets]);
        });
      },
    },
  ],
  build: {
    rolldownOptions: {
      input: { main: 'index.html', app: 'app/index.html' },
    },
  },
});
