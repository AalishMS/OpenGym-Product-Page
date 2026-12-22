import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useSpring, type AnimationPlaybackControls } from 'framer-motion';
import { BAR_KG, PLATE_COAT, PLATE_SIZE, formatKg, platesPerSide, type Plate } from '../stage/plates';
import { useReducedMotion } from '../useReducedMotion';
import './PlateBar.css';

export interface PlateBarHandle {
  /** Takes the bar down and back up: slower and with more bend the heavier it is. */
  rep: () => void;
}

/** Drawn in millimetres, from the middle of the bar. */
const SHOULDER = 655;
const SLEEVE = 445;
const COLLAR = 30;
const mm = (metres: number) => metres * 1000;
const sagOf = (kg: number) => Math.max(0, kg - BAR_KG) * 0.085;

/** The plates for a load, pushed up against the collar one after another. */
function seatPlates(kg: number) {
  let seat = COLLAR + 2;
  return platesPerSide(kg).map((plate, i, all) => {
    const width = mm(PLATE_SIZE[plate].width);
    const x = seat + width / 2;
    seat += width + 3;
    // Two plates of a kind are told apart by where they come in their run.
    return { plate, x, width, key: `${plate}-${i - all.indexOf(plate)}` };
  });
}

function Plates({ kg, side, still }: { kg: number; side: 1 | -1; still: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {seatPlates(kg).map(({ plate, x, width, key }) => (
        <motion.g
          key={key}
          initial={still ? false : { x: SLEEVE + 160, opacity: 0 }}
          animate={{ x, opacity: 1 }}
          exit={still ? undefined : { x: SLEEVE + 220, opacity: 0, transition: { duration: 0.22, ease: [0.5, 0, 0.9, 0.5] } }}
          transition={still ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 34, mass: 0.6 + plate / 40, opacity: { duration: 0.08 } }}
        >
          <PlateFace plate={plate} width={width} side={side} />
        </motion.g>
      ))}
    </AnimatePresence>
  );
}

function PlateFace({ plate, width, side }: { plate: Plate; width: number; side: 1 | -1 }) {
  const radius = mm(PLATE_SIZE[plate].radius);
  const [coat, print] = PLATE_COAT[plate];
  return (
    <>
      <rect className={`plate plate--${coat}`} x={-width / 2} y={-radius} width={width} height={radius * 2} rx={Math.min(12, width * 0.24)} />
      {plate >= 5 && (
        // The left end is the right one mirrored; its lettering is turned back.
        <text className={`plate-mark plate-mark--${print}`} transform={`scale(${side} 1) rotate(-90)`} y={width * 0.02} fontSize={width * 0.78}>
          {formatKg(plate)}
        </text>
      )}
    </>
  );
}

/**
 * A loaded bar seen from the front. It bows under the plates for `kg`, and
 * `progress` (1 to 0) runs down along the shaft.
 */
export function PlateBar({ kg, progress = 0, ref, rider, className = '' }: {
  kg: number;
  progress?: number;
  ref?: Ref<PlateBarHandle>;
  /** An element that goes up and down with the bar: gets its height in mm as --dip. */
  rider?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const reduced = useReducedMotion();
  /** Through a rep the bar keeps the plates it began with, whatever the next set asks for. */
  const [held, setHeld] = useState<number | null>(null);
  const load = held ?? kg;
  const body = useRef<SVGGElement>(null);
  const shaft = useRef<SVGPathElement>(null);
  const spent = useRef<SVGPathElement>(null);
  const ends = useRef<(SVGGElement | null)[]>([]);
  const moving = useRef<AnimationPlaybackControls | null>(null);
  const turn = useRef<number[]>([]);
  const sag = useSpring(sagOf(kg), { stiffness: 330, damping: 11, mass: 1 });
  const y = useMotionValue(0);

  const draw = (bow: number) => {
    // A bow through the middle of the bar, and the sleeves along its tangents.
    const curve = `M${-SHOULDER} ${bow}Q0 ${-bow} ${SHOULDER} ${bow}`;
    shaft.current?.setAttribute('d', curve);
    spent.current?.setAttribute('d', curve);
    const lean = (Math.atan((2 * bow) / SHOULDER) * 180) / Math.PI;
    ends.current[0]?.setAttribute('transform', `translate(${SHOULDER} ${bow}) rotate(${lean})`);
    ends.current[1]?.setAttribute('transform', `translate(${-SHOULDER} ${bow}) scale(-1 1) rotate(${lean})`);
  };
  useMotionValueEvent(sag, 'change', draw);
  useMotionValueEvent(y, 'change', (value) => {
    body.current?.setAttribute('transform', `translate(0 ${value})`);
    rider?.current?.style.setProperty('--dip', String(value));
  });

  useEffect(() => {
    if (reduced) sag.jump(sagOf(load));
    else sag.set(sagOf(load));
  }, [load, reduced, sag]);

  const stop = useCallback(() => {
    moving.current?.stop();
    turn.current.forEach((timer) => window.clearTimeout(timer));
  }, []);
  useEffect(() => stop, [stop]);

  useImperativeHandle(ref, () => ({
    rep() {
      if (reduced) return;
      stop();
      setHeld(kg);
      const pace = 0.62 + kg / 500;
      moving.current = animate(y, [0, 78, 0], {
        duration: pace, times: [0, 0.46, 1], ease: ['easeInOut', [0.3, 0, 0.3, 1]], onComplete: () => setHeld(null),
      });
      // At the turn the hands go up while the plates are still coming down.
      turn.current = [
        window.setTimeout(() => sag.jump(sagOf(kg) * 1.9 + 5, false), pace * 440),
        window.setTimeout(() => sag.set(sagOf(kg)), pace * 440 + 40),
      ];
    },
  }), [kg, reduced, sag, stop, y]);

  const rest = sagOf(load);
  const lean = (Math.atan((2 * rest) / SHOULDER) * 180) / Math.PI;
  return (
    <svg className={`plate-bar ${className}`} viewBox="-1150 -245 2300 490" aria-hidden="true">
      <g ref={body}>
        <path ref={shaft} className="plate-bar-shaft" d={`M${-SHOULDER} ${rest}Q0 ${-rest} ${SHOULDER} ${rest}`} />
        <path
          ref={spent}
          className="plate-bar-spent"
          d={`M${-SHOULDER} ${rest}Q0 ${-rest} ${SHOULDER} ${rest}`}
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1 - progress}
          data-on={progress > 0 || undefined}
        />
        {([1, -1] as const).map((side, i) => (
          <g
            key={side}
            ref={(element) => { ends.current[i] = element; }}
            transform={side > 0
              ? `translate(${SHOULDER} ${rest}) rotate(${lean})`
              : `translate(${-SHOULDER} ${rest}) scale(-1 1) rotate(${lean})`}
          >
            <rect className="plate-bar-steel" x={COLLAR} y={-25} width={SLEEVE} height={50} rx={5} />
            <rect className="plate-bar-steel" x={0} y={-37} width={COLLAR} height={74} rx={5} />
            <Plates kg={load} side={side} still={reduced} />
          </g>
        ))}
      </g>
    </svg>
  );
}
