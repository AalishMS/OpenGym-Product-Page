import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { animate, useMotionValueEvent, type MotionValue } from 'framer-motion';
import { ease, useFollow, type Place } from '../follow';
import { holdAt, holdPage, watchJumps } from '../hold';
import { useReducedMotion } from '../useReducedMotion';
import { useReleaseData } from '../releaseContext';
import { LOAD_STEP, BAR_KG, MAX_LOAD, clampLoad, formatKg, platesPerSide } from '../stage/plates';
import type { Barbell, Impact } from '../stage/barbell';
import { HERO, OPENS, cameraAt, frame, tallShots } from '../stage/shots';
import { OPENING_LOAD, getVisit, updateVisit, useVisit } from '../visit';
import { watchWheel } from '../wheel';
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

/** Where in the dive it has the screen to itself: from just outside the cap until it is as good as through. */
const DIVE = { from: 0.72, to: 0.97 } as const;

/** How long the dive takes in, and back out, in seconds. With no bar to follow the next section only fades in. */
const IN = 2;
const OUT = 1.2;
const PLAIN = 0.5;

/** How long the words take to go and to come back, in seconds. Hero.css fades them. */
const WORDS = 0.3;

/**
 * How far the page has to be scrolled before the hero dives, in screens, and how
 * near the top it has to be before the hero comes back. The two lie apart, so a
 * hand resting on a trackpad cannot send it back and forth.
 */
const LEAVES = 0.04;
const RETURNS = 0.01;

/** And never further than this, in pixels: on a very tall screen one click of a wheel still has to be enough. */
const FURTHEST = 48;

/**
 * The first screen, and the walk round the bar into its end cap. Scrolling only
 * chooses between the two ends of that walk, and a timer plays it, so it takes
 * one scroll and cannot be left half way. The page is held meanwhile, or someone
 * who scrolls on would be past the next section before it opens. The cap is a way
 * through: the next section, `beyond`, lies over this one and shows only inside
 * the cap, until it fills the screen. `dive` is how far along the camera is, from
 * 0 to 1.
 */
export function Hero({ beyondRef, dive }: { beyondRef: RefObject<HTMLElement | null>; dive: MotionValue<number> }) {
  const { config } = useReleaseData();
  const copy = config.hero;
  const reduced = useReducedMotion();
  const { load } = useVisit();
  const section = useRef<HTMLElement>(null);
  const words = useRef<HTMLDivElement>(null);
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
  /** How much of the first screen is below the bottom of a low window, in pixels. */
  const hidden = useRef(0);
  /** Whether the page has left the first screen, which is where the camera is or is going. */
  const through = useRef(false);
  const playing = useRef<{ stop: () => void } | null>(null);
  /** Lets the page scroll again, while it is held for the dive. */
  const letGo = useRef<(() => void) | null>(null);
  /** Whether the next place the page is found in is where someone arrives, and not where they scrolled to. */
  const arriving = useRef(true);
  const wasLive = useRef(false);
  const [failed, setFailed] = useState(false);
  // Without a live bar there is nothing to dive into, so the next section simply comes after the first screen.
  const [still, setStill] = useState(false);
  /** The same two, for what runs between renders. */
  const gone = useRef({ failed: false, still: false });
  const [live, setLive] = useState(false);

  /** The camera for a point in the dive, on this screen. */
  const shotAt = useCallback((at: number, live: Barbell) => {
    const { innerWidth: width } = window;
    const height = place.current.view || window.innerHeight;
    let shots = HERO[frame(width, height)];
    if (shots === HERO.tall) shots = tallShots(width, gap.current.from / height, Math.min(gap.current.to / height, 0.98));
    return cameraAt(shots, at, width / height, live.capHeight());
  }, []);

  const aim = useCallback((cut = false) => {
    const live = stage.current;
    const element = section.current;
    if (!element) return;
    // With motion reduced the bar holds its first pose, and the next section is simply what comes after it.
    const at = reduced || gone.current.still ? 0 : dive.get();
    // The dive has the screen to itself.
    const [scene, under] = [at > DIVE.from && at < DIVE.to ? 'full' : 'open', at > 0.9 ? 'paper' : 'accent'];
    if (element.dataset.scene !== scene) element.dataset.scene = scene;
    if (element.dataset.under !== under) element.dataset.under = under;
    if (!live) return;
    const shot = shotAt(at, live);
    const free = 1 - Math.min(1, at / 0.5);
    live.look({
      ...shot,
      yaw: shot.yaw + pointer.current.x * 5 * free,
      pitch: shot.pitch + pointer.current.y * 2.5 * free,
    }, { cut, pace: at > 0.01 ? 26 : 6 });
  }, [dive, reduced, shotAt]);

  /** Whether the page is past everything that is pinned here. The bar has let go, and nothing is left to dive into. */
  const isPast = () => {
    const { top, height, view } = place.current;
    return view > 0 && -top > height - view + 1;
  };

  /**
   * Opens the next section as far as the cap was just drawn, wherever the timer
   * says it should be. But a jump can pass all of it without a frame being
   * drawn, so beyond the hero the section is open no matter what.
   */
  const reveal = useCallback(() => {
    const [live, next] = [stage.current, beyondRef.current];
    if (!next) return;
    if (reduced || gone.current.still) {
      // There is no dive to open it, and motion may have been switched off half way through one.
      next.style.clipPath = next.style.opacity = '';
      shown.current = { path: '', seen: '' };
      return;
    }
    const { innerWidth: width } = window;
    const height = place.current.view;
    let [path, seen] = ['circle(0)', ''];
    if (isPast()) path = 'none';
    else if (live) {
      const { x, y, radius, open } = live.cap();
      if (radius * height > Math.hypot(width, height) / 2 + height * 0.01) path = 'none';
      else if (open > 0) {
        path = `circle(${(radius * height).toFixed(1)}px at ${(x * height).toFixed(1)}px ${(y * height - behind.current).toFixed(1)}px)`;
        seen = open < 1 ? open.toFixed(3) : '';
      }
    } else if (dive.get() > OPENS) {
      // No bar yet, or no longer: it fades in where the cap would have opened.
      path = 'none';
      seen = dive.get() < 1 ? ease(OPENS, 1, dive.get()).toFixed(3) : '';
    }
    if (shown.current.path !== path) next.style.clipPath = path;
    if (shown.current.seen !== seen) next.style.opacity = seen;
    shown.current = { path, seen };
  }, [beyondRef, dive, reduced]);

  useEffect(reveal, [reveal]);

  useMotionValueEvent(dive, 'change', () => {
    aim();
    if (!stage.current) reveal();
  });

  /** Sends the camera in or back out, from wherever it is. `cut` puts it there at once. */
  const go = useCallback((inwards: boolean, cut = false) => {
    const element = section.current!;
    through.current = inwards;
    playing.current?.stop();
    const left = Math.abs(Number(inwards) - dive.get());
    const seconds = cut ? 0 : Math.max(0.3, left * (stage.current ? (inwards ? IN : OUT) : PLAIN));
    // The words go at once. They come back as the camera does, or the bar would sweep across them.
    element.style.setProperty('--words-wait', `${inwards ? 0 : Math.max(0, seconds - WORDS).toFixed(2)}s`);
    if (inwards) element.dataset.through = '';
    else delete element.dataset.through;
    const before = letGo.current;
    if (!cut) {
      // The new hold comes first, so that turning round half way does not let the page go in between.
      const release = holdPage();
      letGo.current = release;
      before?.();
      // The way back begins just short of the top, and nothing else would take the page there.
      if (!inwards) holdAt(0);
      playing.current = animate(dive, Number(inwards), { duration: seconds, ease: 'easeInOut', onComplete: release });
      return;
    }
    before?.();
    dive.jump(Number(inwards));
    aim(true);
    reveal();
  }, [aim, dive, reveal]);

  /** How far the page can scroll before the hero dives. A low window first gets to see the rest of the first screen. */
  const reach = () => {
    const { view } = place.current;
    return Math.min(view * LEAVES, FURTHEST) + Math.min(hidden.current, view * 0.2);
  };

  /** Goes by where the page is. Before the bar can be drawn there is nothing to play, so that waits for it. */
  const decide = useCallback(() => {
    const { top, view } = place.current;
    if (reduced || gone.current.still || !view) return;
    const arrives = arriving.current;
    // The browser puts a reloaded page back where it was at some point while that loads.
    if (stage.current || document.readyState === 'complete') arriving.current = false;
    const inwards = -top > (through.current ? view * RETURNS : reach());
    if (isPast()) {
      if (dive.get() < 1) go(true, true);
    } else if (inwards !== through.current) {
      if (arrives) go(inwards, true);
      else if (stage.current || gone.current.failed) go(inwards);
    }
  }, [dive, go, reduced]);

  useFollow(section, (now) => {
    place.current = now;
    decide();
    // The screen may have changed shape. Once the next section covers it, the bar has nowhere left to go.
    if (dive.get() < 1) aim();
  });
  // The bar is only drawn when it moves, but the section over it moves with the page.
  useFollow(beyondRef, ({ top }) => {
    behind.current = top;
    reveal();
  });

  // A change of mind about motion is a new arrival: whatever was playing ends, and nothing plays to catch up.
  useEffect(() => {
    const element = section.current!;
    arriving.current = true;
    return () => {
      playing.current?.stop();
      through.current = false;
      delete element.dataset.through;
      if (!gone.current.still) dive.jump(0);
      letGo.current?.();
    };
  }, [dive, reduced]);

  useEffect(watchJumps, []);
  useEffect(() => watchWheel(() => !through.current && -place.current.top <= reach()), []);

  useEffect(() => {
    // The words take more or less room once their typeface arrives, or with larger text.
    const room = new ResizeObserver(() => {
      const top = section.current!.getBoundingClientRect().top;
      hidden.current = Math.max(0, words.current!.clientHeight - document.documentElement.clientHeight);
      gap.current = {
        from: pitch.current!.getBoundingClientRect().bottom - top + 8,
        to: control.current!.getBoundingClientRect().top - top - 6,
      };
      aim();
    });
    room.observe(pitch.current!);
    room.observe(control.current!);
    room.observe(section.current!);
    room.observe(words.current!);
    return () => room.disconnect();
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
    if (!beyondRef.current) return;
    beyondRef.current.style.clipPath = 'none';
    beyondRef.current.style.opacity = '';
    shown.current = { path: 'none', seen: '' };
  }, [beyondRef]);

  const onReady = useCallback((ready: Barbell | null, again: boolean) => {
    const lost = !ready && wasLive.current;
    if (ready) wasLive.current = true;
    stage.current = ready;
    // Closing up under someone who has already scrolled in would throw them down the page.
    const closes = !ready && !through.current && window.scrollY < window.innerHeight * 0.3;
    gone.current = { failed: !ready, still: closes };
    setFailed(!ready);
    setLive(Boolean(ready));
    setStill(closes);
    if (!ready) letGo.current?.();
    if (closes) {
      playing.current?.stop();
      // Nothing opens onto the next section, so it is simply there.
      dive.jump(1);
    }
    if (!ready) {
      aim();
      reveal();
      decide();
    }
    // Only the picture is gone: the load stays as it was.
    if (lost) return;
    opening.current.forEach((timer) => window.clearTimeout(timer));
    opening.current = [];
    ready?.setLift(null);
    ready?.setFloor(FLOOR);
    if (again) {
      ready?.load(getVisit().load, { instant: true });
      aim(true);
      // The page may have reached the top before the bar was back.
      decide();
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
    if (through.current || window.scrollY > reach()) {
      ready?.load(OPENING_LOAD, { instant: true });
      put(OPENING_LOAD);
      // No plate lands to hand its weight to the headline.
      headline.current?.carry(OPENING_LOAD);
      aim(true);
      decide();
      return;
    }
    headline.current?.carry(BAR_KG);
    updateVisit({ load: BAR_KG });
    aim(true);
    ready?.arrive(1.22);
    ready?.dropIn();
    opening.current = OPENING.map(([delay, kg]) => window.setTimeout(() => put(kg), delay));
  }, [aim, decide, dive, put, reduced, reveal]);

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

      <div className="hero-first wrap" ref={words}>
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
    </section>
  );
}
