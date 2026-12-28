/** Opened by render.mjs, which asks for one frame after another. */
import { Engine } from './engine.js';
import { loadLettering } from './lettering.js';
import { FPS, FRAMES, shots } from './film.js';

const ask = new URLSearchParams(location.search);
const [width, height] = [Number(ask.get('w') ?? 1920), Number(ask.get('h') ?? 1080)];
const quality = Number(ask.get('q') ?? 1);
const canvas = document.getElementById('film');
canvas.width = width;
canvas.height = height;

await loadLettering();
const engine = new Engine(canvas, width, height);
const set = { engine, renderer: engine.renderer, width, height, aspect: width / height, wide: width > height };
const built = new Map();

async function draw(frame) {
  const beat = (frame / FPS) * 2;
  const shot = shots.find(({ from, to }) => beat >= from - 1e-6 && beat < to - 1e-6);
  if (!built.has(shot)) {
    // One set at a time keeps a small graphics card comfortable.
    for (const [old, made] of built) { made.strike?.(); built.delete(old); }
    built.set(shot, await shot.build(set));
  }
  const made = built.get(shot);
  await made.ready?.(beat);
  const last = (Math.round((shot.to / 2) * FPS) - 0.05) / FPS;
  engine.expose(frame, FPS, last, (time, dice) => made.stage(time * 2, dice), quality);
}

window.film = {
  frames: FRAMES,
  fps: FPS,
  /** Draws the frames asked for and hands their pixels to the server, a few on the way at a time. `first` is the place of the first of them. */
  async shoot(list, first = 0) {
    const sending = new Set();
    for (const [index, frame] of list.entries()) {
      await draw(frame);
      // A Blob goes to the server forty times faster than the same bytes in an array.
      const body = new Blob([engine.pixels()]);
      const sent = fetch(`/frame/${first + index}`, { method: 'POST', body }).then((answer) => answer.text()).finally(() => sending.delete(sent));
      sending.add(sent);
      if (sending.size >= 5) await Promise.race(sending);
    }
    await Promise.all(sending);
  },
  draw,
};
document.title = 'ready';
if (ask.has('at')) await draw(Number(ask.get('at')));
