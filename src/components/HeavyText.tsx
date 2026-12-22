import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { useReducedMotion } from '../useReducedMotion';
import { loadRatio } from '../stage/plates';

export interface HeavyTextHandle {
  /**
   * Sets the load the letters carry. A strike sends it through them as a wave
   * from the end of the line that was hit.
   */
  carry: (kg: number, strike?: { force: number; from: 'left' | 'right' }) => void;
}

interface Letter {
  element: HTMLElement;
  /** 0 at the start of its line, 1 at the end. */
  along: number;
  ratio: number;
  speed: number;
  goal: number;
  hop: number;
  hopSpeed: number;
  coming: { at: number; goal: number; kick: number; hop: number }[];
}

const TRAVEL = 230;
/** Up to this load the letters widen as they take weight. */
const KNEE = 0.66;

/**
 * Past the knee the width axis heads for `peak`. On a wide screen that is
 * wider still; where the line already fills the screen, the letters are
 * squeezed instead, so they stay inside it however heavy they get.
 */
const paint = (letter: Letter, peak: number) => {
  const ratio = Math.min(1, Math.max(0, letter.ratio));
  // Steps of ten keep neighbouring letters on the same instance of the face.
  const weight = Math.round((100 + 800 * ratio) / 10) * 10;
  const knee = 88 + 37 * KNEE;
  const wide = ratio < KNEE ? 88 + 37 * ratio : knee + ((peak - knee) * (ratio - KNEE)) / (1 - KNEE);
  const width = Math.round(wide * 2) / 2;
  letter.element.style.fontVariationSettings = `'wght' ${weight}, 'wdth' ${width}`;
  // The heavier they are, the more room they need between them.
  letter.element.style.letterSpacing = `${((weight / 900) * 0.014 - 0.036).toFixed(3)}em`;
  letter.element.style.transform = Math.abs(letter.hop) > 0.0005 ? `translateY(${letter.hop.toFixed(4)}em)` : '';
};

/** How wide the letters may get at their heaviest, which the layout decides. */
const peakIn = (element: HTMLElement) => Number(getComputedStyle(element).getPropertyValue('--peak')) || 125;

/** Lines of display type where every letter is as heavy as the load it carries. */
export function HeavyText({ lines, ref, className = '' }: {
  lines: readonly string[];
  ref?: Ref<HeavyTextHandle>;
  className?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const letters = useRef<Letter[]>([]);
  const frame = useRef(0);
  const last = useRef(0);
  const peak = useRef(125);
  const reduced = useReducedMotion();

  useEffect(() => {
    const found: Letter[] = [];
    root.current!.querySelectorAll('.heavy-line').forEach((line) => {
      const spans = [...line.querySelectorAll<HTMLElement>('.heavy-letter')];
      spans.forEach((element, i) => {
        found.push({
          element, along: i / Math.max(1, spans.length - 1),
          ratio: 0, speed: 0, goal: 0, hop: 0, hopSpeed: 0, coming: [],
        });
      });
    });
    letters.current = found;
    peak.current = peakIn(root.current!);
    // Turning a phone or narrowing a window changes the layout under letters that already carry a load.
    const refit = () => {
      const next = peakIn(root.current!);
      if (next === peak.current) return;
      peak.current = next;
      found.forEach((letter) => paint(letter, next));
    };
    window.addEventListener('resize', refit, { passive: true });
    return () => {
      window.removeEventListener('resize', refit);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);

  useImperativeHandle(ref, () => {
    const step = (now: number) => {
      const dt = Math.min(1 / 30, last.current ? (now - last.current) / 1000 : 1 / 60);
      last.current = now;
      let moving = false;
      for (const letter of letters.current) {
        while (letter.coming.length && letter.coming[0].at <= now) {
          const { goal, kick, hop } = letter.coming.shift()!;
          letter.goal = goal;
          letter.speed += kick;
          letter.hopSpeed += hop;
        }
        for (let i = 0; i < 2; i++) {
          const h = dt / 2;
          letter.speed += (-260 * (letter.ratio - letter.goal) - 19 * letter.speed) * h;
          letter.ratio += letter.speed * h;
          letter.hopSpeed += (-620 * letter.hop - 21 * letter.hopSpeed) * h;
          letter.hop += letter.hopSpeed * h;
        }
        const settled = !letter.coming.length
          && Math.abs(letter.ratio - letter.goal) < 0.002 && Math.abs(letter.speed) < 0.02
          && Math.abs(letter.hop) < 0.0008 && Math.abs(letter.hopSpeed) < 0.02;
        if (settled) {
          letter.ratio = letter.goal;
          letter.hop = letter.speed = letter.hopSpeed = 0;
        } else moving = true;
        paint(letter, peak.current);
      }
      frame.current = moving ? requestAnimationFrame(step) : 0;
    };

    return {
      carry(kg, strike) {
        const goal = loadRatio(kg);
        const now = performance.now();
        for (const letter of letters.current) {
          if (reduced) {
            Object.assign(letter, { ratio: goal, goal, speed: 0, hop: 0, hopSpeed: 0, coming: [] });
            paint(letter, peak.current);
            continue;
          }
          const distance = !strike ? 0 : strike.from === 'right' ? 1 - letter.along : letter.along;
          letter.coming.push({
            at: now + distance * TRAVEL,
            goal,
            kick: strike ? strike.force * 1.6 : 0,
            hop: strike ? -strike.force * (0.9 - distance * 0.45) : 0,
          });
        }
        if (!reduced && !frame.current) {
          last.current = 0;
          frame.current = requestAnimationFrame(step);
        }
      },
    };
  }, [reduced]);

  return (
    <span className={`heavy ${className}`} aria-hidden="true" ref={root}>
      {lines.map((line) => (
        <span className="heavy-line" key={line}>
          {line.split(' ').map((word, i) => (
            <span key={i}>
              {i > 0 && ' '}
              <span className="heavy-word">
                {[...word].map((letter, k) => <span className="heavy-letter" key={k}>{letter}</span>)}
              </span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
