import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { MotionValue } from 'framer-motion';
import { clamp, useFollow, type Place } from '../follow';
import { useReducedMotion } from '../useReducedMotion';
import { useReleaseData } from '../releaseContext';
import { LOAD_STEP, BAR_KG, MAX_LOAD, clampLoad, formatKg, platesPerSide } from '../stage/plates';
import type { Barbell, Impact } from '../stage/barbell';
import { HERO, cameraAt, capOpen, capRadius, frame, tallShots } from '../stage/shots';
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

/** How far below the bar's middle the floor lies, in metres. */
const FLOOR = -0.42;

/** How many screens of the hero lie underneath the next section. Hero.css says why. */
const UNDER = 1;

/** Where in the hero's scroll the dive has the screen to itself: from just outside the cap until it is as good as through. */
const DIVE = { from: 0.72, to: 0.97 } as const;

/** How long the page has to stand still, in milliseconds, before the dive finishes by itself. */
const REST = 400;

/** How far someone has to scroll back, in progress, to take the dive into their own hands again. */
const SLACK = 0.02;

/** How long the camera takes its time to catch up with the page after that, in milliseconds. */
const CATCH_UP = 500;

/**
 * The first screen, and the walk round the bar into its end cap. The cap is a
 * way through: the next section, `beyond`, lies over the end of this one and
 * shows only inside it, until it fills the screen. `heldOpen` tells that
 * section when the dive has finished by itself, ahead of the page.
 */
export function Hero({ beyondRef, heldOpen }: { beyondRef: RefObject<HTMLElement | null>; heldOpen: MotionValue<number> }) {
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
  const place = useRef<Place>({ top: 0, height: 0, view: 0 });
  /** The top of the section behind the cap, and how it was last shown. */
  const behind = useRef(0);
  const shown = useRef({ path: '', seen: '' });
  /** Where the tall layout leaves room for the bar, from under the words to above the control. */
  const gap = useRef({ from: 0, to: 1 });
  /** The timer that waits for the page to stop. */
  const rest = useRef(0);
  /** Which way the dive was finished, and the furthest the page has come that way since. Null while the dive follows the page. */
  const hold = useRef<{ inwards: boolean; furthest: number } | null>(null);
  /** When someone last scrolled back out of a hold. */
  const freed = useRef(-Infinity);
  const wasLive = useRef(false);
  const [failed, setFailed] = useState(false);
  // Without a live bar there is nothing to scroll around, so the hero closes up.
  const [still, setStill] = useState(false);
  const [live, setLive] = useState(false);

  /** From 0 at the top of the page to 1 where the next section takes over. */
  const progress = useCallback(() => {
    const { top, height, view } = place.current;
    // With motion reduced the bar holds its first pose, and the facts are simply what comes after it.
    const travel = reduced ? 0 : height - view * (1 + UNDER);
    return travel > 40 ? clamp(-top / travel) : 0;
  }, [reduced]);

  /** The camera for a point in the hero's scroll, on this screen. */
  const shotAt = useCallback((at: number, live: Barbell) => {
    const { innerWidth: width } = window;
    const height = place.current.view || window.innerHeight;
    let shots = HERO[frame(width, height)];
    if (shots === HERO.tall) shots = tallShots(width, gap.current.from / height, Math.min(gap.current.to / height, 0.98));
    return cameraAt(shots, at, width / height, live.capHeight());
  }, []);

  /**
   * How far into the dive the cap is still just closed. Looked for again each
   * time, because turning a phone on its side moves it.
   */
  const edgeOf = useCallback((live: Barbell) => {
    let [shut, open]: [number, number] = [DIVE.from, 1];
    for (let i = 0; i < 16; i++) {
      const middle = (shut + open) / 2;
      const { fov, distance } = shotAt(middle, live);
      if (capOpen(capRadius(fov, distance)) === 0) shut = middle;
      else open = middle;
    }
    return shut;
  }, [shotAt]);

  const aim = useCallback((cut = false) => {
    const live = stage.current;
    const element = section.current;
    if (!live || !element) return;
    const held = hold.current;
    // Held shut, it waits right where the cap closes, so that scrolling on moves the picture again as soon as it can.
    const at = held ? (held.inwards ? 1 : edgeOf(live)) : progress();
    const shot = shotAt(at, live);
    // A dive that finishes by itself takes about a second. Scrolled back out of, it must not snap to the page.
    const gentle = held ? 6 : performance.now() - freed.current < CATCH_UP ? 12 : 0;
    const free = 1 - Math.min(1, at / 0.5);
    live.look({
      ...shot,
      yaw: shot.yaw + pointer.current.x * 5 * free,
      pitch: shot.pitch + pointer.current.y * 2.5 * free,
    }, { cut, pace: gentle || (at > 0.01 ? 26 : 6) });
    // The dive has the screen to itself.
    const [scene, under] = [at > DIVE.from && at < DIVE.to ? 'full' : 'open', at > 0.9 ? 'paper' : 'accent'];
    if (element.dataset.scene !== scene) element.dataset.scene = scene;
    if (element.dataset.under !== under) element.dataset.under = under;
  }, [edgeOf, progress, shotAt]);

  /** The dive follows the page again, and nothing waits for the page to stop. */
  const letGo = useCallback(() => {
    window.clearTimeout(rest.current);
    hold.current = null;
    heldOpen.set(0);
  }, [heldOpen]);

  /**
   * A page left inside the dive would show the next section through a hole that
   * cuts across its text. So once the page has stopped there, the camera goes on
   * the way it was going, in or back out, and stays there.
   */
  const awaitRest = useCallback((down: boolean) => {
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      const live = stage.current;
      const at = progress();
      if (hold.current || !live || reduced || at === 1) return;
      // Before the cap opens this is only the end of the bar, which is fine to stop at.
      if (at <= edgeOf(live)) return;
      hold.current = { inwards: down, furthest: at };
      if (down) heldOpen.set(1);
      aim();
    }, REST);
  }, [aim, edgeOf, heldOpen, progress, reduced]);

  /**
   * Hears where the page has moved to. Scrolling on towards the held end changes
   * nothing, since the camera is already there: it must never back away from
   * someone who keeps going. Before the cap opens the next section does not fill
   * the screen yet, so a page that comes back that far is never held open.
   */
  const moved = useCallback((at: number, down: boolean) => {
    const [held, live] = [hold.current, stage.current];
    if (held && live) {
      const { inwards } = held;
      held.furthest = inwards ? Math.max(held.furthest, at) : Math.min(held.furthest, at);
      const shut = at <= edgeOf(live);
      const back = Math.abs(at - held.furthest) > SLACK || (inwards && shut);
      if (back) freed.current = performance.now();
      if (back || (inwards ? at === 1 : shut)) letGo();
    }
    awaitRest(down);
  }, [awaitRest, edgeOf, letGo]);

  // Neither outlives the page, nor a change of mind about motion.
  useEffect(() => letGo, [letGo, reduced]);

  /**
   * Opens the next section as far as the cap was just drawn, wherever scrolling
   * says it should be. But a jump can pass the whole dive without drawing any of
   * it, so a little way beyond, the section is open no matter what.
   */
  const reveal = useCallback(() => {
    const [live, next] = [stage.current, beyondRef.current];
    const { top, height: length, view: height } = place.current;
    const passed = -top - (length - height * (1 + UNDER)) > height * 0.3;
    if (!next) return;
    if (reduced) {
      // There is no dive to open it, and motion may have been switched off half way through one.
      next.style.clipPath = next.style.opacity = '';
      shown.current = { path: '', seen: '' };
      return;
    }
    if (!live && !passed) return;
    const { innerWidth: width } = window;
    const { x, y, radius, open } = live?.cap() ?? { x: 0, y: 0, radius: 0, open: 0 };
    let [path, seen] = ['circle(0)', ''];
    if (passed || radius * height > Math.hypot(width, height) / 2 + height * 0.01) path = 'none';
    else if (open > 0) {
      path = `circle(${(radius * height).toFixed(1)}px at ${(x * height).toFixed(1)}px ${(y * height - behind.current).toFixed(1)}px)`;
      seen = open < 1 ? open.toFixed(3) : '';
    }
    if (shown.current.path !== path) next.style.clipPath = path;
    if (shown.current.seen !== seen) next.style.opacity = seen;
    shown.current = { path, seen };
  }, [beyondRef, reduced]);

  useEffect(reveal, [reveal]);

  useFollow(section, (now) => {
    const was = progress();
    const over = was === 1 && now.height === place.current.height && now.view === place.current.view;
    place.current = now;
    const at = progress();
    // The page is measured again whenever anything changes size, which is not the same as moving.
    if (at !== was) moved(at, at > was);
    // Once the next section covers it, the bar has nowhere left to go.
    if (!over || at < 1) aim();
  });
  // The bar is only drawn when it moves, but the section behind it moves with the page.
  useFollow(beyondRef, ({ top }) => {
    behind.current = top;
    reveal();
    // With no bar there is no dive to say when the header is over the next section.
    if (!stage.current) section.current!.dataset.under = top < 36 ? 'paper' : 'accent';
  });

  useEffect(() => {
    // The words take more or less room once their typeface arrives, or with larger text.
    const words = new ResizeObserver(() => {
      const top = section.current!.getBoundingClientRect().top;
      gap.current = {
        from: pitch.current!.getBoundingClientRect().bottom - top + 8,
        to: control.current!.getBoundingClientRect().top - top - 6,
      };
      aim();
    });
    words.observe(pitch.current!);
    words.observe(control.current!);
    words.observe(section.current!);
    return () => words.disconnect();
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

  /** The bar is needed further down the page, so what lies behind its end simply stays open. */
  const onLeave = useCallback(() => {
    stage.current = null;
    letGo();
    if (!beyondRef.current) return;
    beyondRef.current.style.clipPath = 'none';
    beyondRef.current.style.opacity = '';
    shown.current = { path: 'none', seen: '' };
  }, [beyondRef, letGo]);

  const onReady = useCallback((ready: Barbell | null, again: boolean) => {
    const lost = !ready && wasLive.current;
    if (ready) wasLive.current = true;
    stage.current = ready;
    // Someone may have reloaded the page inside the dive. They were on their way in, for all anyone knows.
    if (ready) awaitRest(true);
    else letGo();
    setFailed(!ready);
    setLive(Boolean(ready));
    // Closing up under someone who has already scrolled in would throw them down the page.
    setStill(!ready && window.scrollY < window.innerHeight * 0.3);
    if (lost) {
      // Only the picture is gone: the load stays as it was, and what the dive had hidden comes back.
      delete section.current?.dataset.scene;
      delete section.current?.dataset.under;
      beyondRef.current?.style.removeProperty('clip-path');
      beyondRef.current?.style.removeProperty('opacity');
      return;
    }
    opening.current.forEach((timer) => window.clearTimeout(timer));
    opening.current = [];
    ready?.setLift(null);
    ready?.setFloor(FLOOR);
    if (again) {
      ready?.load(getVisit().load, { instant: true });
      aim(true);
      return;
    }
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
      // No plate lands to hand its weight to the headline.
      headline.current?.carry(OPENING_LOAD);
      aim(true);
      return;
    }
    headline.current?.carry(BAR_KG);
    updateVisit({ load: BAR_KG });
    aim(true);
    ready?.arrive(1.22);
    ready?.dropIn();
    opening.current = OPENING.map(([delay, kg]) => window.setTimeout(() => put(kg), delay));
  }, [aim, awaitRest, beyondRef, letGo, put, reduced]);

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
      data-live={live || undefined}
      data-lost={failed || undefined}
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
        {!failed && <BarStage onReady={onReady} onImpact={onImpact} onDraw={reveal} onLeave={onLeave} />}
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
              <a className="link hero-film" href="#film">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3c-.7-.4-1.6.1-1.6.9Z" /></svg>
                {config.film.linkLabel}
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
