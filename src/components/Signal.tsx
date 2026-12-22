import { useEffect, useRef, type RefObject } from 'react';
import { useAccent } from '../accentContext';
import { useReducedMotion } from '../useReducedMotion';
import './Signal.css';

const WAVES = 9;
/** Where each wave's gaps begin when the signal breaks up. */
const SEEDS = [0.12, 0.71, 0.38, 0.94, 0.55, 0.03, 0.82, 0.27, 0.64];
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Radio waves around an element, each one the element's own outline further
 * out. When `on` turns false they break up and fall back to where they came
 * from. It draws only while it is on screen and something is moving.
 */
export function Signal({ on, source }: { on: boolean; source: RefObject<HTMLElement | null> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { accent } = useAccent();
  const reduced = useReducedMotion();
  const live = useRef({ on, color: accent.seed, wake: () => {} });

  useEffect(() => {
    live.current.on = on;
    live.current.color = accent.seed;
    live.current.wake();
  }, [on, accent]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const now = live.current;
    const context = canvas.getContext('2d');
    if (!context) return;
    let frame = 0;
    let then = 0;
    let visible = false;
    let strength = now.on ? 1 : 0;
    let phase = 0.4;
    let box = { x: 0, y: 0, width: 0, height: 0, radius: 0, reach: 0 };
    let density = 1;

    const measure = () => {
      const area = canvas.getBoundingClientRect();
      const from = source.current?.getBoundingClientRect();
      if (!from || !area.width) return;
      density = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(area.width * density);
      canvas.height = Math.round(area.height * density);
      const x = from.left - area.left;
      const y = from.top - area.top;
      box = {
        x, y, width: from.width, height: from.height, radius: from.width * 0.13,
        reach: Math.max(x, area.width - x - from.width, 320) * 1.02,
      };
      wake();
    };

    const draw = () => {
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (strength < 0.004) return;
      context.strokeStyle = now.color;
      const front = strength * 1.3;
      for (let i = 0; i < WAVES; i++) {
        const out = (i + phase) / WAVES;
        const near = clamp((front - out) * 5) * clamp(out * 9);
        if (!near) continue;
        const d = out ** 1.12 * box.reach;
        context.globalAlpha = near * (1 - out) ** 0.8 * (0.3 + 0.7 * strength);
        context.lineWidth = 1.25 + 11 * (1 - out) ** 2.4;
        if (strength > 0.985) context.setLineDash([]);
        else {
          const period = 90 + 260 * out;
          context.setLineDash([period * strength ** 1.4, period * (1 - strength ** 1.4)]);
          context.lineDashOffset = SEEDS[i] * period + (1 - strength) * 340 * (i % 2 ? 1 : -1);
        }
        context.beginPath();
        context.roundRect(box.x - d, box.y - d, box.width + 2 * d, box.height + 2 * d, box.radius + d);
        context.stroke();
      }
      context.globalAlpha = 1;
    };

    const tick = (time: number) => {
      frame = 0;
      const dt = Math.min(0.1, (time - then) / 1000);
      then = time;
      const target = now.on ? 1 : 0;
      if (reduced) strength = target;
      else {
        // A signal comes back faster than it lets go.
        const pace = target > strength ? 1.7 : 1.05;
        strength += Math.sign(target - strength) * Math.min(Math.abs(target - strength), dt * pace);
        phase = (phase + dt * 0.62) % 1;
      }
      draw();
      if (visible && !reduced && (strength > 0 || target)) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame) return;
      then = performance.now();
      frame = requestAnimationFrame(tick);
    };
    now.wake = wake;

    const size = new ResizeObserver(measure);
    size.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    sight.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      sight.disconnect();
      now.wake = () => {};
    };
  }, [reduced, source]);

  return <canvas ref={canvasRef} className="signal" aria-hidden="true" />;
}
