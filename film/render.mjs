/**
 * Renders the film.
 *
 *   node render.mjs --out work/wide.mkv                       the whole film
 *   node render.mjs --from 240 --to 480 --quality 0.3 --out …  part of it, rough
 *   node render.mjs --sheet 12 --out work/sheet.png            every 12th frame, side by side
 *   … --size 1080x1920                                         the upright cut
 *
 * Needs ffmpeg, a Chromium for Playwright and the takes from takes/README.md.
 */
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const TAKES = process.env.TAKES ?? join(homedir(), '.cache/opengym-film/takes');
const ask = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((part) => {
  const [key, ...value] = part.trim().split(' ');
  return [key, value.join(' ') || true];
}));
const [width, height] = (ask.size ?? '1920x1080').split('x').map(Number);
const quality = Number(ask.quality ?? 1);
const out = ask.out ?? 'work/film.mkv';
mkdirSync(dirname(out), { recursive: true });

/** A Chromium that Playwright keeps, newest first. */
const browserAt = () => {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = join(homedir(), '.cache/ms-playwright');
  const found = readdirSync(cache).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse()
    .map((name) => join(cache, name, 'chrome-linux64/chrome')).find(existsSync);
  if (!found) throw new Error('No Chromium. Run `npx playwright install chromium`, or set CHROMIUM.');
  return found;
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
let deliver;
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (request.method === 'POST') {
    const parts = [];
    request.on('data', (part) => parts.push(part));
    request.on('end', () => deliver(Number(path.split('/').pop()), Buffer.concat(parts), () => response.end()));
    return;
  }
  const file = path.startsWith('/takes/') ? join(TAKES, normalize(path.slice(6))) : join(HERE, normalize(path === '/' ? '/index.html' : path));
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const browser = await chromium.launch({
  executablePath: browserAt(),
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl-egl', '--disable-gpu-vsync'],
  env: {
    ...process.env,
    // On a laptop with two graphics cards, take the stronger one.
    ...(existsSync('/usr/share/glvnd/egl_vendor.d/10_nvidia.json') && {
      __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json',
    }),
  },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) console.error('page:', message.text().slice(0, 600)); });
page.on('pageerror', (error) => { console.error('page:', error.stack ?? error); process.exitCode = 1; });
page.setDefaultTimeout(60_000);
const open = async () => {
  await page.goto(`http://127.0.0.1:${server.address().port}/?w=${width}&h=${height}&q=${quality}`);
  await page.waitForFunction(() => document.title === 'ready', undefined, { timeout: 60_000 });
};
await open();

const { frames: all, fps } = await page.evaluate(() => ({ frames: window.film.frames, fps: window.film.fps }));
const from = Number(ask.from ?? 0);
const to = Math.min(all, Number(ask.to ?? all));
const every = Number(ask.sheet ?? 1);
let list = Array.from({ length: Math.ceil((to - from) / every) }, (_, i) => from + i * every);
if (ask.at) list = ask.at.split(',').map(Number);
const input = ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-'];
const columns = Number(ask.columns ?? (width > height ? 4 : 8));
const args = ask.sheet || ask.at
  ? ['-vf', `vflip,scale=${ask.cell ?? (width > height ? 640 : 270)}:-1:flags=area,tile=${Math.min(columns, list.length)}x${Math.ceil(list.length / columns)}:padding=4`, '-frames:v', '1', '-update', '1']
  : ['-vf', 'vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv444p10le', '-c:v', 'libx264', '-threads', '4', '-preset', 'veryfast', '-crf', String(ask.crf ?? 8), '-g', '30',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const encoder = spawn('ffmpeg', ['-v', 'error', '-y', ...input, ...args, out], { stdio: ['pipe', 'inherit', 'inherit'] });
const closed = new Promise((done) => encoder.on('close', done));
// Frames are sent while the next ones are drawn, and may arrive out of turn. The answer to each waits until it is written.
const waiting = new Map();
const start = performance.now();
let [next, writing] = [0, false];
deliver = async (index, pixels, done) => {
  waiting.set(index, [pixels, done]);
  if (writing) return;
  writing = true;
  while (waiting.has(next)) {
    const [frame, answer] = waiting.get(next);
    waiting.delete(next++);
    if (!encoder.stdin.write(frame)) await new Promise((ready) => encoder.stdin.once('drain', ready));
    answer();
    if (next % 120 === 0) console.log(`${next}/${list.length}  ${((performance.now() - start) / next).toFixed(0)} ms a frame`);
  }
  writing = false;
};
page.setDefaultTimeout(0);
// A page keeps the frames it has sent until it feels like clearing up, so it is not given many.
const LOT = 300;
for (let first = 0; first < list.length; first += LOT) {
  if (first) await open();
  await page.evaluate(([frames, at]) => window.film.shoot(frames, at), [list.slice(first, first + LOT), first]);
}
encoder.stdin.end();
await closed;
console.log(`${list.length} frames in ${((performance.now() - start) / 1000).toFixed(1)} s: ${out}`);
await browser.close();
server.close();
