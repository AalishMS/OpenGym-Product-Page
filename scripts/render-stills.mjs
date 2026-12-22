// Takes every picture of the barbell from the site's own renderer:
//   public/stage/*.webp   stand-ins for browsers without WebGL or scripts
//   public/og-image.png   the preview shown where the site is shared
// Run `node scripts/render-stills.mjs` and open the address it prints in any
// browser with WebGL. It saves the files and stops by itself.
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { createServer } from 'vite';

const folders = { '.webp': 'public/stage', '.png': 'public' };

const vite = await createServer({
  server: { port: 5199, open: false },
  plugins: [{
    name: 'save-stills',
    configureServer(server) {
      server.middlewares.use('/save', async (request, response) => {
        const name = basename(request.url ?? '');
        const folder = folders[name.slice(name.lastIndexOf('.'))];
        if (request.method !== 'POST' || !folder) {
          response.writeHead(400).end();
          return;
        }
        const parts = [];
        for await (const part of request) parts.push(part);
        await mkdir(resolve(folder), { recursive: true });
        await writeFile(resolve(folder, name), Buffer.concat(parts));
        console.log(`Saved ${folder}/${name} (${Math.round(Buffer.concat(parts).length / 1024)} KB)`);
        response.end();
        if (request.headers['x-last']) {
          await server.close();
          process.exit(0);
        }
      });
    },
  }],
});
await vite.listen();
console.log(`Open ${vite.resolvedUrls.local[0]}scripts/stills.html`);
