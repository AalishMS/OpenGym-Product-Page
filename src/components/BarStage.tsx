import { useEffect, useRef } from 'react';
import { useAccent } from '../accentContext';
import { useReducedMotion } from '../useReducedMotion';
import { Barbell, type Impact } from '../stage/barbell';
import './BarStage.css';

const INK = '#0d0d0d';
const PAPER = '#f2f2f1';

/**
 * The live barbell. Hands its stage to the caller once it can draw, or null
 * when it can't or no longer can, and the caller shows a BarStill instead.
 */
export function BarStage({ onReady, onImpact, onDraw }: {
  onReady: (stage: Barbell | null) => void;
  onImpact?: (impact: Impact) => void;
  /** Where the lifted bar was drawn, and where it locks out, as shares of the height. */
  onDraw?: (shaft: number, lockout: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<Barbell | null>(null);
  const { accent, appearance } = useAccent();
  const reduced = useReducedMotion();
  // What a stage that starts late needs to catch up with.
  const latest = useRef({ onReady, onImpact, onDraw, accent, appearance, reduced });

  useEffect(() => {
    latest.current = { onReady, onImpact, onDraw, accent, appearance, reduced };
    stageRef.current?.setPalette({ accent: accent.seed, ink: INK, paper: appearance === 'dark' ? INK : PAPER });
    stageRef.current?.setStill(reduced);
  });

  useEffect(() => {
    const canvas = canvasRef.current!;
    const observers: { disconnect: () => void }[] = [];
    let gone = false;

    const fail = () => {
      stageRef.current?.destroy();
      stageRef.current = null;
      if (!gone) latest.current.onReady(null);
    };

    // Let the page paint before compiling shaders.
    const start = window.setTimeout(() => {
      let stage: Barbell;
      try {
        stage = new Barbell(canvas, {
          onImpact: (impact) => latest.current.onImpact?.(impact),
          onDraw: (shaft, lockout) => latest.current.onDraw?.(shaft, lockout),
        });
      } catch {
        fail();
        return;
      }
      stageRef.current = stage;
      const now = latest.current;
      stage.setPalette({ accent: now.accent.seed, ink: INK, paper: now.appearance === 'dark' ? INK : PAPER });
      stage.setStill(now.reduced);
      canvas.addEventListener('stagelost', fail);
      const size = new ResizeObserver(() => stage.resize());
      size.observe(canvas);
      const sight = new IntersectionObserver(([entry]) => stage.setVisible(entry.isIntersecting), { rootMargin: '20%' });
      sight.observe(canvas);
      observers.push(size, sight);
      // Plates are lettered in the page's own face, which may still be on its way.
      document.fonts.load('900 60px Archivo').then(() => !gone && stage.restamp()).catch(() => {});
      now.onReady(stage);
    }, 30);

    return () => {
      gone = true;
      window.clearTimeout(start);
      observers.forEach((observer) => observer.disconnect());
      canvas.removeEventListener('stagelost', fail);
      stageRef.current?.destroy();
      stageRef.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="bar-canvas" aria-hidden="true" />;
}
