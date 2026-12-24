import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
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
const curve = (bow: number) => `M${-SHOULDER} ${bow}Q0 ${-bow} ${SHOULDER} ${bow}`;
const sagOf = (kg: number) => Math.max(0, kg - BAR_KG) * 0.085;

/**
 * The shaft is the same curve drawn over and over, each line narrower and a
 * little higher or lower, which rounds it off however far it bows.
 */
const SHAFT = ['edge', 'steel', 'belly', 'light', 'glint', 'knurl'] as const;

/** Where the hands go, in millimetres along the shaft, with a smooth ring in each stretch. */
const KNURL = (() => {
  const dashes: number[] = [];
  let at = 0;
  for (const [from, to] of [[70, 235], [243, 505], [595, 715], [805, 1067], [1075, 1240]]) {
    dashes.push(0, from - at);
    for (at = from; at < to; at += 5) dashes.push(2, 3);
  }
  return [...dashes, 0, 2 * SHOULDER].join(' ');
})();

/** Fine lines turned round the sleeve: where the first one is, and how far on the next. */
const GROOVE = { from: COLLAR + 23, every: 14, wide: 2, count: 29 };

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

function Plates({ kg, side, still, paint }: { kg: number; side: 1 | -1; still: boolean; paint: string }) {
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
          <PlateEdge plate={plate} width={width} side={side} paint={paint} />
        </motion.g>
      ))}
    </AnimatePresence>
  );
}

/** A plate seen edge on: round from top to bottom, with a rolled lip on both sides. */
function PlateEdge({ plate, width, side, paint }: { plate: Plate; width: number; side: 1 | -1; paint: string }) {
  const radius = mm(PLATE_SIZE[plate].radius);
  const [coat, print] = PLATE_COAT[plate];
  const shape = { x: -width / 2, y: -radius, width, height: radius * 2, rx: Math.min(12, width * 0.24) };
  return (
    <>
      <rect className={`plate plate--${coat}`} {...shape} />
      <rect fill={`url(#${paint}lip)`} {...shape} />
      <rect fill={`url(#${paint}round)`} {...shape} />
      {plate >= 5 && (
        // The left end is the right one mirrored; its lettering is turned back.
        <text className={`plate-mark plate-mark--${print}`} transform={`scale(${side} 1) rotate(-90)`} y={width * 0.02} fontSize={width * 0.7}>
          {formatKg(plate)}
        </text>
      )}
    </>
  );
}

/** Light from above, on something round that lies along the bar. */
function Round({ id, stops }: { id: string; stops: readonly (readonly [at: number, color: string, opacity?: number])[] }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      {stops.map(([at, color, opacity]) => <stop key={at} offset={at} stopColor={color} stopOpacity={opacity} />)}
    </linearGradient>
  );
}

/** A loaded bar seen from the front. It bows under the plates for `kg`. */
export function PlateBar({ kg, ref, rider, className = '' }: {
  kg: number;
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
  const paint = useId();
  const shaft = useRef<SVGGElement>(null);
  const ends = useRef<(SVGGElement | null)[]>([]);
  const moving = useRef<AnimationPlaybackControls | null>(null);
  const turn = useRef<number[]>([]);
  const sag = useSpring(sagOf(kg), { stiffness: 330, damping: 11, mass: 1 });
  const y = useMotionValue(0);

  const draw = (bow: number) => {
    // A bow through the middle of the bar, and the sleeves along its tangents.
    for (const line of shaft.current?.children ?? []) line.setAttribute('d', curve(bow));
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
      <defs>
        <Round id={`${paint}steel`} stops={[[0, '#6f7477'], [0.1, '#b9bdbf'], [0.27, '#fbfcfc'], [0.4, '#c3c7c9'], [0.62, '#7b8083'], [0.84, '#43474a'], [0.95, '#6d7275'], [1, '#54585b']]} />
        <Round id={`${paint}round`} stops={[[0, '#fff', 0.5], [0.05, '#fff', 0.26], [0.24, '#fff', 0.1], [0.45, '#000', 0], [0.8, '#000', 0.24], [0.97, '#000', 0.42], [1, '#000', 0.3]]} />
        <linearGradient id={`${paint}lip`}>
          <stop offset="0" stopOpacity="0.42" />
          <stop offset="0.1" stopOpacity="0" />
          <stop offset="0.14" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.24" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.76" stopOpacity="0" />
          <stop offset="0.88" stopOpacity="0.14" />
          <stop offset="1" stopOpacity="0.5" />
        </linearGradient>
        {/* A pattern on one rectangle. Drawn as a path of separate lines, it cost Chromium another part of the page when several tabs shared the graphics card. */}
        <linearGradient id={`${paint}grooves`} gradientUnits="userSpaceOnUse" x1={GROOVE.from} x2={GROOVE.from + GROOVE.every} spreadMethod="repeat">
          <stop offset="0" stopColor="#2c3032" stopOpacity="0.32" />
          <stop offset={GROOVE.wide / GROOVE.every} stopColor="#2c3032" stopOpacity="0.32" />
          <stop offset={(GROOVE.wide + 0.6) / GROOVE.every} stopColor="#2c3032" stopOpacity="0" />
          <stop offset={1 - 0.6 / GROOVE.every} stopColor="#2c3032" stopOpacity="0" />
          <stop offset="1" stopColor="#2c3032" stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <g ref={body}>
        <g ref={shaft}>
          {SHAFT.map((line) => (
            <path key={line} className={`plate-bar-shaft plate-bar-shaft--${line}`} d={curve(rest)} strokeDasharray={line === 'knurl' ? KNURL : undefined} />
          ))}
        </g>
        {([1, -1] as const).map((side, i) => (
          <g
            key={side}
            ref={(element) => { ends.current[i] = element; }}
            transform={side > 0
              ? `translate(${SHOULDER} ${rest}) rotate(${lean})`
              : `translate(${-SHOULDER} ${rest}) scale(-1 1) rotate(${lean})`}
          >
            <rect fill={`url(#${paint}steel)`} x={COLLAR} y={-25} width={SLEEVE} height={50} rx={4} />
            <rect className="plate-bar-grooves" fill={`url(#${paint}grooves)`} x={GROOVE.from - 1} y={-24.5} width={GROOVE.every * GROOVE.count} height={49} />
            <rect fill={`url(#${paint}steel)`} x={0} y={-37} width={COLLAR} height={74} rx={5} />
            {[6, COLLAR - 8].map((x) => <rect key={x} className="plate-bar-seam" x={x} y={-36} width={2} height={72} />)}
            <Plates kg={load} side={side} still={reduced} paint={paint} />
          </g>
        ))}
      </g>
    </svg>
  );
}
