import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useReducedMotion } from '../useReducedMotion';
import { useReleaseData } from '../releaseContext';
import { LOAD_STEP, BAR_KG, MAX_LOAD, clampLoad, formatKg, platesPerSide } from '../stage/plates';
import type { Barbell, Camera, Impact } from '../stage/barbell';
import { HERO, frame, tallShots, type Shot } from '../stage/shots';
import { OPENING_LOAD, getVisit, updateVisit, useVisit } from '../visit';
import { BarStage } from './BarStage';
import { BarStill } from './BarStill';
import { DownloadIcon } from './DownloadIcon';
import { HeavyText, type HeavyTextHandle } from './HeavyText';
import { RollingFigure } from './RollingFigure';
import { StepButton } from './StepButton';
import './Hero.css';

/** The opening: the plates that go on one after the other, and the total after each. */
const OPENING: readonly [delay: number, kg: number][] = [[420, 70], [820, 110], [1180, OPENING_LOAD]];

const smooth = (t: number) => t * t * (3 - 2 * t);

function shotAt(shots: readonly Shot[], progress: number): Camera {
  let i = 0;
  while (i < shots.length - 2 && progress > shots[i + 1].at) i++;
  const a = shots[i];
  const b = shots[i + 1];
  const t = Math.min(1, Math.max(0, (progress - a.at) / (b.at - a.at)));
  // The dive speeds up all the way in; every other move eases at both ends.
  const e = i === shots.length - 2 ? t : smooth(t);
  const between = (key: keyof Camera) => a[key] + (b[key] - a[key]) * e;
  return {
    yaw: between('yaw'), pitch: between('pitch'), x: between('x'), y: between('y'),
    fov: between('fov'), left: between('left'), up: between('up'),
    distance: a.distance * (b.distance / a.distance) ** e,
  };
}

export function Hero() {
  const { config } = useReleaseData();
  const copy = config.hero;
  const reduced = useReducedMotion();
  const { load } = useVisit();
  const section = useRef<HTMLElement>(null);
  const pitch = useRef<HTMLDivElement>(null);
  const control = useRef<HTMLDivElement>(null);
  const headline = useRef<HeavyTextHandle>(null);
  const stage = useRef<Barbell | null>(null);
  const opening = useRef<number[]>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const drag = useRef<number | null>(null);
  const carried = useRef(BAR_KG);
  const [failed, setFailed] = useState(false);
  // Without a live bar there is nothing to scroll around, so the hero closes up.
  const [still, setStill] = useState(false);

  const aim = useCallback((cut = false) => {
    const live = stage.current;
    const element = section.current;
    if (!live || !element) return;
    const { innerWidth: width, innerHeight: height } = window;
    // With motion reduced the bar holds its first pose, and the facts are simply what comes after it.
    const travel = reduced ? 0 : element.offsetHeight - height;
    const { top } = element.getBoundingClientRect();
    const progress = travel > 40 ? Math.min(1, Math.max(0, -top / travel)) : 0;
    let shots = HERO[frame(width, height)];
    if (shots === HERO.tall) {
      const from = (pitch.current!.getBoundingClientRect().bottom - top + 8) / height;
      const to = (control.current!.getBoundingClientRect().top - top - 6) / height;
      shots = tallShots(width, from, Math.min(to, 0.98));
    }
    const shot = shotAt(shots, progress);
    const free = 1 - Math.min(1, progress / 0.6);
    live.look({
      ...shot,
      yaw: shot.yaw + pointer.current.x * 5 * free,
      pitch: shot.pitch + pointer.current.y * 2.5 * free,
    }, { cut, pace: progress > 0.68 ? 24 : progress > 0.01 ? 7 : 3 });
    live.setDive(Math.min(1, Math.max(0, (progress - 0.84) / 0.1)));
    // The dive has the screen to itself, and comes out on the next section's paper, where its title is already rising.
    element.dataset.scene = progress > 0.74 && progress < 0.96 ? 'full' : 'open';
    element.dataset.under = progress > 0.9 ? 'paper' : 'accent';
  }, [reduced]);

  useEffect(() => {
    const move = () => aim();
    window.addEventListener('scroll', move, { passive: true });
    window.addEventListener('resize', move, { passive: true });
    // The words take more or less room once their typeface arrives, or with larger text.
    const words = new ResizeObserver(move);
    words.observe(pitch.current!);
    return () => {
      words.disconnect();
      window.removeEventListener('scroll', move);
      window.removeEventListener('resize', move);
    };
  }, [aim]);
  useEffect(() => () => opening.current.forEach((timer) => window.clearTimeout(timer)), []);

  /** Plates decide when the type gets heavier: it takes the load as they land. */
  const onImpact = useCallback(({ force, side }: Impact) => {
    if (side < 0) return;
    headline.current?.carry(carried.current, { force, from: 'right' });
    if (getVisit().loaded) navigator.vibrate?.(Math.round(6 + force * 14));
  }, []);

  const put = useCallback((kg: number) => {
    const lighter = kg < carried.current;
    carried.current = kg;
    updateVisit({ load: kg });
    stage.current?.load(kg);
    // Plates going on hand over their weight as they land. Coming off, or with nothing to see land, there is no wait.
    if (lighter || reduced || !stage.current) headline.current?.carry(kg, lighter ? undefined : { force: 0.6, from: 'right' });
  }, [reduced]);

  const onReady = useCallback((ready: Barbell | null) => {
    const lost = !ready && stage.current;
    stage.current = ready;
    setFailed(!ready);
    // Closing up under someone who has already scrolled in would throw them down the page.
    setStill(!ready && window.scrollY < window.innerHeight * 0.3);
    if (lost) {
      // Only the picture is gone: the load stays as it was, and the header comes back if the dive had sent it away.
      delete section.current?.dataset.scene;
      delete section.current?.dataset.under;
      return;
    }
    opening.current.forEach((timer) => window.clearTimeout(timer));
    opening.current = [];
    if (reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ready?.load(OPENING_LOAD, { instant: true });
      headline.current?.carry(OPENING_LOAD);
      carried.current = OPENING_LOAD;
      aim(true);
      return;
    }
    // Someone who arrives further down the page finds the bar already loaded.
    if (window.scrollY > window.innerHeight * 0.5) {
      ready?.load(OPENING_LOAD, { instant: true });
      put(OPENING_LOAD);
      aim(true);
      return;
    }
    headline.current?.carry(BAR_KG);
    updateVisit({ load: BAR_KG });
    aim(true);
    ready?.arrive(1.22);
    ready?.dropIn();
    opening.current = OPENING.map(([delay, kg]) => window.setTimeout(() => put(kg), delay));
  }, [aim, put, reduced]);

  const change = (kg: number) => {
    opening.current.forEach((timer) => window.clearTimeout(timer));
    const next = clampLoad(kg);
    if (next === getVisit().load) return;
    updateVisit({ loaded: true });
    put(next);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (reduced) return;
    if (drag.current !== null) {
      const dx = event.clientX - drag.current;
      drag.current = event.clientX;
      stage.current?.spin(dx * 0.05);
    }
    if (event.pointerType !== 'mouse') return;
    pointer.current = { x: event.clientX / window.innerWidth - 0.5, y: event.clientY / window.innerHeight - 0.5 };
    aim();
  };

  const plates = platesPerSide(load);

  return (
    <section
      className="hero"
      data-ground="accent"
      data-still={still || undefined}
      ref={section}
      onPointerMove={onPointerMove}
      onPointerDown={(event) => {
        if (!(event.target as HTMLElement).closest('a, button, p, h1')) drag.current = event.clientX;
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => (drag.current = null)}
    >
      <div className="hero-stage">
        {!failed && <BarStage onReady={onReady} onImpact={onImpact} />}
      </div>

      <div className="hero-first wrap">
        {failed && <BarStill name="hero" />}
        <noscript><BarStill name="hero" /></noscript>
        <h1 className="hero-headline">
          <span className="sr-only">OpenGym — Free Gym App &amp; Offline Workout Tracker. Make every set count.</span>
          <HeavyText lines={copy.headline} ref={headline} />
        </h1>

        <div className="hero-foot">
          <div className="hero-pitch" ref={pitch}>
            <p className="lede">{copy.description} <span className="hero-more">{copy.descriptionMore}</span></p>
            <div className="hero-actions">
              <a className="btn btn-solid btn-drop" href={config.links.download} target="_blank" rel="noopener noreferrer">
                {copy.downloadLabel}
                <DownloadIcon />
              </a>
              <a className="link hero-explore" href="#features">{copy.exploreLabel}</a>
            </div>
          </div>

          <div className="hero-load" role="group" aria-label={copy.load.label} ref={control}>
            <StepButton kind="minus" label={copy.load.lighter} disabled={load <= BAR_KG} onStep={() => change(getVisit().load - LOAD_STEP)} />
            <p className="hero-kg">
              <RollingFigure value={formatKg(load)} kg={load} />
              <span aria-hidden="true">kg</span>
            </p>
            <StepButton kind="plus" label={copy.load.heavier} disabled={load >= MAX_LOAD} onStep={() => change(getVisit().load + LOAD_STEP)} />
            <p className="hero-plates" aria-hidden="true">
              {plates.length ? `${plates.map(formatKg).join(' + ')} ${copy.load.eachSide}` : copy.load.empty}
            </p>
            <span className="sr-only" aria-live="polite">{formatKg(load)} kg</span>
          </div>
        </div>
      </div>

      <ul className="hero-facts wrap">
        {copy.facts.map((fact) => (
          <li key={fact.title}>
            <strong>{fact.title}</strong>
            <span>{fact.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
