import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { animate, inView as whenInView, useInView, useMotionValue, useMotionValueEvent, type AnimationPlaybackControls } from 'framer-motion';
import { config } from '../config';
import { whenCalm } from '../follow';
import { historyEnd, historyMilestones, historyStart } from '../history';
import { useReleaseData } from '../releaseContext';
import { useMedia } from '../useMedia';
import { useReducedMotion } from '../useReducedMotion';
import { RollingFigure } from './RollingFigure';
import { Title } from './Title';
import './History.css';

const copy = config.history;
const DAY = 86_400_000;
const start = Date.parse(historyStart);
const span = Date.parse(historyEnd) - start;
const position = (date: string) => ((Date.parse(date) - start) / span) * 100;
const dayNumber = (date: string) => Math.round((Date.parse(date) - start) / DAY);
/** Made once: a formatter takes longer to build than all else a new version changes here. */
const dates = (options: Intl.DateTimeFormatOptions) => {
  const { format } = new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' });
  return (date: string) => format(new Date(date));
};
const longDate = dates({ month: 'long', day: 'numeric' });
const shortDate = dates({ month: 'short', day: 'numeric' });
const monthName = dates({ month: 'short' });

const last = historyMilestones.length - 1;
const mostCode = Math.max(...historyMilestones.map((item) => item.linesOfCode));
// The first of every month between the first commit and the latest release.
const months: string[] = [];
for (const tick = new Date(Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth() + 1, 1));
  tick.getTime() <= Date.parse(historyEnd);
  tick.setUTCMonth(tick.getUTCMonth() + 1)) {
  months.push(tick.toISOString().slice(0, 10));
}

const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value));

/** How many older versions still show behind the one in front. */
const DEEP = 6;
/** A horizontal swipe this long (px) on the screens steps one version. */
const SWIPE_DISTANCE = 40;
/** A touch must travel this far (px) sideways on the bar before it scrubs. */
const SCRUB_SLOP = 8;

/**
 * Stands a version in the stack. `ahead` counts versions from the one in
 * front: older ones recede behind it, and the next one is still on its way
 * down from the viewer's side.
 */
function stand(card: HTMLElement, ahead: number) {
  const shade = card.lastElementChild as HTMLElement;
  const hidden = ahead >= 1 || ahead <= -DEEP;
  card.style.visibility = hidden ? 'hidden' : '';
  if (hidden) return;
  if (ahead > 0) {
    const away = ahead ** 1.4;
    card.style.transform = `translate3d(0, ${away * 64}%, ${away * 460}px) rotateX(${away * -40}deg)`;
    card.style.opacity = String(1 - clamp((ahead - 0.4) / 0.5));
    shade.style.opacity = '0';
  } else {
    const back = -ahead;
    card.style.transform = `translate3d(0, ${back * -4.6}%, ${back * -190}px)`;
    card.style.opacity = String(clamp(DEEP - back));
    shade.style.opacity = String(clamp(back * 0.19, 0, 0.86));
  }
}

/**
 * Waits until the scrolling slows, and then for the first few pictures if they
 * come soon. Returns how to call it off.
 */
function whenReady(stage: HTMLElement, then: () => void) {
  let off = false;
  const stop = whenCalm(async () => {
    const first = [...stage.querySelectorAll('img')].slice(0, 8);
    const loaded = first.map((image) => {
      image.loading = 'eager';
      return image.decode().catch(() => {});
    });
    await Promise.race([Promise.all(loaded), new Promise((resolve) => window.setTimeout(resolve, 1200))]);
    if (!off) then();
  });
  return () => {
    off = true;
    stop();
  };
}

function Chevron({ back = false }: { back?: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={back ? 'm14.5 5-7 7 7 7' : 'm9.5 5 7 7-7 7'} /></svg>;
}

export function History() {
  const { releases } = useReleaseData();
  const reduced = useReducedMotion();
  // On the server, and with reduced motion, the section simply shows the latest version.
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const [started, setStarted] = useState(false);
  const [chosen, setChosen] = useState(last);
  const [playing, setPlaying] = useState(false);
  // Until it is first seen, the stack waits at day zero.
  const active = plays && !started ? 0 : chosen;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  /** The walked part of the bar, what carries the thumb along it, and the date over the thumb. */
  const walked = useRef<HTMLElement>(null);
  const walk = useRef<HTMLDivElement>(null);
  const date = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ x: number; touch: boolean; moved: boolean } | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const motion = useRef<AnimationPlaybackControls | null>(null);
  /** The version in front, with every step in between while the stack moves. */
  const front = useMotionValue(last);
  const playingNow = useRef(false);

  const near = useInView(section, { once: true, margin: '120% 0px' });
  const onScreen = useInView(section);
  const inView = useInView(section, { amount: 0.4 });
  const milestone = historyMilestones[active];

  const arrange = useCallback((now: number) => {
    cards.current.forEach((card, i) => card && stand(card, i - now));
    const from = Math.min(last - 1, Math.max(0, Math.floor(now)));
    const [a, b] = [position(historyMilestones[from].date), position(historyMilestones[from + 1].date)];
    const at = a + (b - a) * (now - from);
    walked.current!.style.transform = `translateX(${at - 100}%)`;
    walk.current!.style.transform = `translateX(${at}%)`;
    date.current!.style.transform = `translateX(${-at}%)`;
    stage.current!.dataset.arranged = '';
  }, []);

  useMotionValueEvent(front, 'change', (now) => {
    arrange(now);
    if (playingNow.current) setChosen(Math.round(now));
  });

  const play = useCallback(() => {
    motion.current?.stop();
    playingNow.current = true;
    setStarted(true);
    setPlaying(true);
    front.jump(0);
    setChosen(0);
    motion.current = animate(front, last, {
      duration: 4.6,
      delay: 0.25,
      ease: [0.45, 0.05, 0.35, 1],
      onComplete: () => {
        playingNow.current = false;
        setPlaying(false);
      },
    });
  }, [front]);

  const select = (index: number) => {
    const to = clamp(index, 0, last);
    motion.current?.stop();
    playingNow.current = false;
    setStarted(true);
    setPlaying(false);
    setChosen(to);
    if (reduced) front.jump(to);
    else motion.current = animate(front, to, { type: 'spring', stiffness: 190, damping: 27, mass: 0.9 });
  };

  // Seen for the first time by someone who stops there, it plays forward, unless they have already picked a version.
  useEffect(() => {
    if (started) return;
    front.jump(plays ? 0 : last);
    arrange(front.get());
    if (!plays) return;
    let callOff = () => {};
    const stop = whenInView(stage.current!, () => {
      callOff = whenReady(stage.current!, play);
      return () => callOff();
    }, { amount: 0.35 });
    return () => {
      stop();
      callOff();
    };
  }, [plays, started, front, arrange, play]);
  useEffect(() => () => motion.current?.stop(), []);

  // Scrolled past while it plays, it waits where it is.
  useEffect(() => {
    if (!playingNow.current) return;
    if (onScreen) motion.current?.play();
    else motion.current?.pause();
  }, [onScreen]);

  // Versions go by too fast to load on the way, so have them ready before then:
  // in the order they play, a few at a time and not in the middle of a fling, as all of that holds up the scroll.
  useEffect(() => {
    if (!near) return;
    const images = stage.current!.querySelectorAll('img');
    let next = 0;
    let gone = false;
    const load = async () => {
      while (!gone && next < images.length) {
        const image = images[next++];
        image.loading = 'eager';
        await image.decode().catch(() => {});
      }
    };
    const stop = whenCalm(() => {
      for (let line = 0; line < 4; line++) void load();
    });
    return () => {
      gone = true;
      stop();
    };
  }, [near]);

  // Left and right step through versions while the section is on screen, no focus needed.
  useEffect(() => {
    if (!inView) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return;
      event.preventDefault();
      select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Snap the pointer to the nearest milestone so dragging scrubs through versions.
  const selectAt = (clientX: number) => {
    const rect = track.current?.getBoundingClientRect();
    if (!rect) return;
    const percent = ((clientX - rect.left) / rect.width) * 100;
    const distance = (i: number) => Math.abs(position(historyMilestones[i].date) - percent);
    const nearest = historyMilestones.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0);
    if (nearest !== active || playing) select(nearest);
  };

  // A mouse scrubs from the first press. A touch waits: a tap selects on release and a
  // sideways drag scrubs, while a vertical swipe is left to the browser to scroll the page.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const touch = event.pointerType !== 'mouse';
    drag.current = { x: event.clientX, touch, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (touch) return;
    event.currentTarget.focus();
    selectAt(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    if (!gesture) return;
    if (gesture.touch && !gesture.moved) {
      if (Math.abs(event.clientX - gesture.x) < SCRUB_SLOP) return;
      gesture.moved = true;
    }
    selectAt(event.clientX);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    drag.current = null;
    if (gesture?.touch && !gesture.moved) selectAt(event.clientX);
  };

  const onStagePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipe.current = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY };
  };
  const onStagePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = swipe.current;
    swipe.current = null;
    if (!gesture) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    // Swiping left brings in the newer version, like turning a page.
    select(active + (dx < 0 ? 1 : -1));
  };

  const onTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: active - 1, ArrowDown: active - 1, ArrowRight: active + 1, ArrowUp: active + 1, Home: 0, End: last,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    select(moves[event.key]);
  };

  const day = dayNumber(milestone.date);
  // The counter is as heavy as the code that stood behind that day.
  const code = milestone.linesOfCode / mostCode;
  const axes = `'wght' ${(110 + 790 * code).toFixed(0)}, 'wdth' ${(90 + 28 * code).toFixed(1)}`;
  const now = position(milestone.date);

  return (
    <section id="history" ref={section} className="history" data-ground="night" aria-labelledby="history-title">
      <div className="history-room wrap">
        <div className="history-head">
          <Title id="history-title" lines={copy.headline} />
          <p className="lede">
            {copy.description}{' '}
            <span className="history-hint history-hint--pointer">{copy.hint.pointer}</span>
            <span className="history-hint history-hint--touch">{copy.hint.touch}</span>
          </p>
        </div>

        <div className="history-now" aria-live={playing ? 'off' : 'polite'}>
          <p className="history-day">
            <span aria-hidden="true">{copy.dayLabel}</span>
            <RollingFigure value={String(day)} axes={axes} />
            <span className="sr-only">{copy.dayLabel} {day}</span>
          </p>
          <p className="history-date">{longDate(milestone.date)}, {milestone.version}</p>
          <h3>{milestone.title}</h3>
          <p className="history-summary">{milestone.summary}</p>
        </div>

        <div
          ref={stage}
          className="history-stage"
          onPointerDown={onStagePointerDown}
          onPointerUp={onStagePointerUp}
          onPointerCancel={() => { swipe.current = null; }}
        >
          {historyMilestones.map((item, i) => (
            <div
              key={item.commit}
              ref={(element) => { cards.current[i] = element; }}
              className="history-card"
              aria-hidden={i !== active}
              style={{ zIndex: i }}
              onClick={() => i < active && select(i)}
            >
              {item.screens ? item.screens.map((screen) => (
                <img
                  key={screen.src}
                  src={screen.src}
                  alt={i === active ? `${screen.alt} (${item.version})` : ''}
                  width={540}
                  height={1200}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              )) : (
                <>
                  <p className="history-blank"><b>$ git init</b>{copy.noScreens}</p>
                  <p className="history-blank"><b>$ flutter run</b></p>
                </>
              )}
              <i className="history-shade" />
            </div>
          ))}
        </div>
      </div>

      <div className="history-timeline wrap">
        <button type="button" className="step" onClick={() => select(active - 1)} disabled={active === 0} aria-label={copy.previous}><Chevron back /></button>
        <div
          ref={track}
          className="history-track"
          role="slider"
          tabIndex={0}
          aria-label={copy.trackLabel}
          aria-valuemin={0}
          aria-valuemax={last}
          aria-valuenow={active}
          aria-valuetext={`${longDate(milestone.date)}, ${milestone.version}: ${milestone.title}`}
          onKeyDown={onTrackKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { drag.current = null; }}
        >
          {/* A plate on the bar for every release, as tall as the list of things it changed. */}
          <div className="history-rail" aria-hidden="true">
            <div className="history-line"><i ref={walked} /></div>
            {releases.filter(({ date }) => position(date) <= 100).map(({ version, date, changes }) => (
              <i
                key={version}
                className="history-release"
                data-past={position(date) <= now || undefined}
                style={{ left: `${position(date)}%`, '--changes': changes.length } as CSSProperties}
              />
            ))}
            <div className="history-walk" ref={walk}><i className="history-thumb"><span ref={date}>{shortDate(milestone.date)}</span></i></div>
          </div>
          <div className="history-months" aria-hidden="true">
            {months.map((date) => (
              <span key={date} style={{ left: `${position(date)}%` }}>{monthName(date)}</span>
            ))}
          </div>
        </div>
        <button type="button" className="step" onClick={() => select(active + 1)} disabled={active === last} aria-label={copy.next}><Chevron /></button>
        <button type="button" className="link history-replay" onClick={play} disabled={playing || reduced}>{copy.replay}</button>
      </div>
    </section>
  );
}
