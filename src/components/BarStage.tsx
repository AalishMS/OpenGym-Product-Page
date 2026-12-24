import { useEffect, useRef } from 'react';
import { useAccent } from '../accentContext';
import { useReducedMotion } from '../useReducedMotion';
import { Barbell, LETTERS, type Impact } from '../stage/barbell';
import './BarStage.css';

const INK = '#0d0d0d';
const PAPER = '#f2f2f1';

/** A place on the page the bar can stand in. */
interface Scene {
  holder: HTMLElement;
  /** Whether it is on screen, or about to be. */
  inSight: boolean;
  enter: (stage: Barbell, again: boolean) => void;
  leave: () => void;
  fail: () => void;
  onImpact: (impact: Impact) => void;
  onDraw: (stage: Barbell) => void;
}

/**
 * There is one bar. The scenes that show it are never on screen together, so
 * it is carried from one to the next: building a second one would stop the
 * page for a moment, right as someone scrolls towards it.
 */
const scenes = new Set<Scene>();
const visited = new WeakSet<Scene>();
let bar: { canvas: HTMLCanvasElement; stage: Barbell | null } | null = null;
let holding: Scene | null = null;
/** The last scene to ask for the bar, while it is still being built. */
let waiting: Scene | null = null;
let broken = false;

function drop() {
  broken = true;
  bar?.stage?.destroy();
  bar?.canvas.remove();
  bar = holding = null;
  scenes.forEach((scene) => scene.fail());
}

function carry(to: Scene) {
  if (!bar?.stage || holding === to) return;
  const { canvas, stage } = bar;
  holding?.leave();
  holding = to;
  if (canvas.parentElement !== to.holder) to.holder.append(canvas);
  const again = visited.has(to);
  visited.add(to);
  stage.setVisible(to.inSight);
  to.enter(stage, again);
  stage.resize();
}

async function build(first: Scene) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bar-canvas';
  first.holder.append(canvas);
  const mine = (bar = { canvas, stage: null as Barbell | null });
  try {
    const stage = await Barbell.create(canvas, {
      onImpact: (impact) => holding?.onImpact(impact),
      onDraw: (drawn) => holding?.onDraw(drawn),
    });
    if (bar !== mine) {
      stage.destroy();
      return;
    }
    mine.stage = stage;
  } catch {
    if (bar === mine) drop();
    return;
  }
  canvas.addEventListener('stagelost', drop);
  new ResizeObserver(() => mine.stage!.resize()).observe(canvas);
  // Plates are lettered in the page's own face, which may still be on its way.
  document.fonts.load(LETTERS).then(() => mine.stage!.restamp()).catch(() => {});
  // The scene it was built for sets itself up either way, even if the bar goes straight on
  // to the one on screen, which need not be the one that asked last.
  const next = [...scenes].find((scene) => scene.inSight) ?? waiting;
  for (const scene of [first, next]) if (scene && scenes.has(scene)) carry(scene);
  waiting = null;
}

function ask(scene: Scene) {
  if (broken) scene.fail();
  else if (bar?.stage) carry(scene);
  else if (bar) waiting = scene;
  else void build(scene);
}

/**
 * Shows the live barbell while this part of the page is near the screen. Hands
 * its stage to the caller once it can draw, and `again` each time it comes
 * back; says so when it goes elsewhere; and gives null when it can't be drawn,
 * for the caller to show a BarStill instead.
 */
export function BarStage({ onReady, onLeave, onImpact, onDraw }: {
  onReady: (stage: Barbell | null, again: boolean) => void;
  onLeave?: () => void;
  onImpact?: (impact: Impact) => void;
  /** Hears of every frame, in time for the page to move with it. */
  onDraw?: (stage: Barbell) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const { accent, appearance } = useAccent();
  const reduced = useReducedMotion();
  const latest = useRef({ onReady, onLeave, onImpact, onDraw });
  const looks = useRef(() => {});

  useEffect(() => {
    latest.current = { onReady, onLeave, onImpact, onDraw };
    looks.current = () => {
      bar?.stage?.setPalette({ accent: accent.seed, ink: INK, paper: appearance === 'dark' ? INK : PAPER });
      bar?.stage?.setStill(reduced);
    };
    looks.current();
  });

  useEffect(() => {
    const scene: Scene = {
      holder: holder.current!,
      inSight: false,
      enter: (stage, again) => {
        looks.current();
        latest.current.onReady(stage, again);
      },
      leave: () => latest.current.onLeave?.(),
      fail: () => latest.current.onReady(null, false),
      onImpact: (impact) => latest.current.onImpact?.(impact),
      onDraw: (stage) => latest.current.onDraw?.(stage),
    };
    scenes.add(scene);
    // Let the page paint before compiling shaders.
    const start = window.setTimeout(() => ask(scene), 30);
    const watch = (rootMargin: string, tell: (seen: boolean) => void) => {
      const observer = new IntersectionObserver((entries) => tell(entries[entries.length - 1].isIntersecting), { rootMargin });
      observer.observe(scene.holder.parentElement!);
      return observer;
    };
    const near = watch('70%', (seen) => seen && bar?.stage && ask(scene));
    const sight = watch('20%', (seen) => {
      scene.inSight = seen;
      if (holding === scene) bar?.stage?.setVisible(seen);
    });
    return () => {
      window.clearTimeout(start);
      near.disconnect();
      sight.disconnect();
      scenes.delete(scene);
      if (scenes.size) return;
      bar?.stage?.destroy();
      bar?.canvas.remove();
      bar = holding = null;
    };
  }, []);

  return <div ref={holder} className="bar-holder" aria-hidden="true" />;
}
