import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { animate, motion, useInView, useMotionTemplate, useMotionValue, useSpring, useTransform, type MotionStyle } from 'framer-motion';
import { config, mockupData } from '../config';
import { useAccent, type Accent, type Appearance } from '../accentContext';
import { flood } from '../flood';
import { useReducedMotion } from '../useReducedMotion';
import { AppMockup, type MockScreen } from './AppMockup';
import { Device } from './Device';
import './Personalization.css';

const copy = config.personalization;

/** An accent as a plate, seen face on. The chosen one is on the bar, whose end shows through the hole. */
function Disc({ accent, order, chosen, arrived, onPick }: {
  accent: Accent;
  order: number;
  chosen: boolean;
  arrived: boolean;
  onPick: (from: Element) => void;
}) {
  const id = useId();
  const face = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  // It rolls, so how far it has travelled is also how far it has turned.
  const x = useMotionValue(0);
  const turn = useTransform(x, (at) => (at / ((face.current?.offsetWidth || 120) / 2)) * (180 / Math.PI));

  useEffect(() => {
    if (reduced) {
      x.jump(0);
      return;
    }
    if (!arrived) {
      x.jump(-window.innerWidth * 1.1);
      return;
    }
    const roll = animate(x, 0, { type: 'spring', stiffness: 46, damping: 10.5, mass: 1, delay: (config.appAccents.length - 1 - order) * 0.075 });
    return () => roll.stop();
  }, [arrived, reduced, order, x]);

  const nudge = (to: number) => {
    if (!reduced && arrived) animate(x, to, { type: 'spring', stiffness: 210, damping: 13 });
  };

  return (
    <button
      type="button"
      className="disc"
      aria-pressed={chosen}
      onClick={() => onPick(face.current!)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && nudge(14)}
      onPointerLeave={(event) => event.pointerType === 'mouse' && nudge(0)}
    >
      <motion.span className="disc-face" ref={face} style={{ x, rotate: turn, '--disc': accent.seed } as MotionStyle}>
        <svg viewBox="-100 -100 200 200" aria-hidden="true">
          <circle className="disc-rim" r="99" />
          <circle className="disc-dish" r="88" />
          <circle className="disc-groove" r="57" />
          <circle className="disc-hub" r="31" />
          <path id={`${id}t`} d="M-65 0A65 65 0 0 1 65 0" fill="none" />
          <path id={`${id}b`} d="M-80 0A80 80 0 0 0 80 0" fill="none" />
          <text className="disc-print"><textPath href={`#${id}t`} startOffset="50%">{accent.name}</textPath></text>
          <text className="disc-print"><textPath href={`#${id}b`} startOffset="50%">{config.brand.name}</textPath></text>
          <circle className="disc-hole" r="13" />
          <circle className="disc-sleeve" r="12" />
        </svg>
      </motion.span>
      <span className="disc-name">{accent.name}</span>
    </button>
  );
}

function Choice<T extends string>({ label, options, value, onChoose }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChoose: (value: T, from: Element) => void;
}) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={(event) => option.value !== value && onChoose(option.value, event.currentTarget)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Personalization() {
  const { accent, appearance, setLook } = useAccent();
  const [screen, setScreen] = useState<MockScreen>('plan');
  const [shown, setShown] = useState<MockScreen>('plan');
  const reduced = useReducedMotion();
  const rack = useRef<HTMLDivElement>(null);
  const arrived = useInView(rack, { once: true, amount: 0.3 });

  // The phone leans towards the pointer and spins round to show another screen.
  const spin = useMotionValue(0);
  const lean = { stiffness: 90, damping: 16 };
  const leanX = useSpring(0, lean);
  const leanY = useSpring(0, lean);
  const rotateY = useTransform([spin, leanY], ([turn, across]: number[]) => -17 + turn + across);
  const rotateX = useTransform(leanX, (down) => 7 + down);
  const transform = useMotionTemplate`rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(2deg)`;
  const sheen = useTransform(rotateY, (yaw) => Math.sin((yaw * Math.PI) / 180));
  const pose: MotionStyle = reduced ? { rotateY: -10, rotateX: 4 } : { transform };

  const follow = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse' || reduced) return;
    const box = event.currentTarget.getBoundingClientRect();
    leanY.set(((event.clientX - box.left) / box.width - 0.5) * 26);
    leanX.set(((event.clientY - box.top) / box.height - 0.5) * -12);
  };

  const turnTo = (next: MockScreen) => {
    setScreen(next);
    if (reduced) {
      setShown(next);
      return;
    }
    spin.jump(spin.get() % 360);
    animate(spin, 360, {
      type: 'spring', stiffness: 74, damping: 15, restDelta: 0.05,
      // The screen changes while the phone shows its back.
      onUpdate: (turn) => turn > 150 && setShown(next),
      onComplete: () => spin.jump(0),
    });
  };

  return (
    <section id="personalization" className="yours" data-ground="accent" aria-labelledby="yours-title" onPointerMove={follow}>
      <div className="yours-layout wrap">
        <div className="yours-text">
          <h2 id="yours-title" className="title title--loads">
            {copy.headline.map((line) => <span key={line}>{line}</span>)}
          </h2>
          <p className="lede">{copy.description}</p>
        </div>

        <div className="yours-rack" ref={rack} role="group" aria-label={copy.accentLabel}>
          {config.appAccents.map((option, i) => (
            <Disc
              key={option.name}
              accent={option}
              order={i % 4}
              chosen={option.name === accent.name}
              arrived={arrived}
              onPick={(from) => option.name !== accent.name && flood(from, () => setLook({ accent: option }))}
            />
          ))}
        </div>

        <div className="yours-looks">
          <Choice<Appearance>
            label={copy.appearanceLabel}
            options={(['light', 'dark'] as const).map((value) => ({ value, label: copy.appearances[value] }))}
            value={appearance}
            onChoose={(value, from) => flood(from, () => setLook({ appearance: value }))}
          />
        </div>

        <div className="yours-stage">
          <div className="yours-phone">
            <Device solid pose={pose} sheen={sheen}>
              <AppMockup screen={shown} />
            </Device>
          </div>
          <Choice<MockScreen>
            label={copy.screenLabel}
            options={copy.screens.map((value) => ({ value, label: mockupData.screenLabels[value] }))}
            value={screen}
            onChoose={turnTo}
          />
          <p className="yours-note">{shown === 'log' || shown === 'keypad' ? copy.planNote : copy.note}</p>
        </div>
      </div>
    </section>
  );
}
