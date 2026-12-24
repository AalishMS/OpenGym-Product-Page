import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { useMotionValueEvent, useSpring } from 'framer-motion';
import { config } from '../config';
import { CLOSE, clamp, useFollow } from '../follow';
import { formatKg } from '../stage/plates';
import { useReducedMotion } from '../useReducedMotion';
import { RollingFigure } from './RollingFigure';
import { Title } from './Title';
import './Progress.css';

const copy = config.progressShowcase;
const points: readonly number[] = copy.points;
const last = points.length - 1;
const least = Math.min(...points);
const most = Math.max(...points);
// A personal record is any week that beats every week before it.
const records = points.map((value, i) => i > 0 && value > Math.max(...points.slice(0, i)));

/** All in percent of the chart: how high the lightest and the heaviest week stand. */
const LOW = 80;
const HIGH = 40;
const y = (value: number) => LOW - ((value - least) / (most - least)) * (LOW - HIGH);

/** The page's margin on most screens, until the chart has measured the real one. */
const MARGIN = 4.2;

/** How far past the last week scrolling draws, in weeks' worth of the whole. */
const OVERRUN = 0.04;

/** The last week the line has got to, partway through them. A spring may stop a hair short of one. */
const weekAt = (part: number) => Math.floor(clamp(part, 0, 1) * last + 0.04);

/** The height of the line partway through the weeks, from 0 to 1. */
const heightAt = (part: number) => {
  const at = clamp(part, 0, 1) * last;
  const week = Math.min(last - 1, Math.floor(at));
  return y(points[week] + (points[week + 1] - points[week]) * (at - week));
};

/** The line is drawn in short pieces, each a little heavier than the one before. */
const PIECES = 4;

/** The weeks spread between two margins, while the line and its ground run on to the edges of the screen. */
const plot = (margin: number) => {
  const x = (week: number) => margin + (week / last) * (100 - 2 * margin);
  const [start, end] = [y(points[0]), y(points[last])];
  return {
    x,
    ground: `polygon(0 ${start}%, ${points.map((value, i) => `${x(i)}% ${y(value)}%`).join(', ')}, 100% ${end}%, 100% 100%, 0 100%)`,
    pieces: [
      { from: [0, start], to: [margin, start], load: 0 },
      ...points.slice(1).flatMap((value, i) => Array.from({ length: PIECES }, (_, piece) => {
        const at = (part: number) => [x(i + part), y(points[i] + (value - points[i]) * part)];
        return { from: at(piece / PIECES), to: at((piece + 1) / PIECES), load: (i + piece / PIECES) / last };
      })),
      { from: [100 - margin, end], to: [100, end], load: 1 },
    ],
  };
};

/** The weeks span only a few plates, so the figure takes the chart's own scale, from light to black. */
const axes = (value: number) => {
  const load = (value - least) / (most - least);
  return `'wght' ${(260 + 640 * load).toFixed(0)}, 'wdth' ${(96 + 26 * load).toFixed(1)}`;
};

const rules = [100, 110];

export function Progress() {
  const chart = useRef<HTMLDivElement>(null);
  const curtain = useRef<HTMLDivElement>(null);
  const drawing = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLElement>(null);
  const stem = useRef<HTMLElement>(null);
  const dot = useRef<HTMLElement>(null);
  const readout = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const breadth = useRef(0);
  const reduced = useReducedMotion();
  const [week, setWeek] = useState(last);
  const [margin, setMargin] = useState(MARGIN);
  const { x, ground, pieces } = useMemo(() => plot(margin), [margin]);
  /** What the readout goes by: the end of the line as scrolling draws it, a pointer, or the keyboard. */
  const follows = useRef<'line' | 'pointer' | 'keys'>('line');
  /** Where a finger came down, until it is clear that it isn't just scrolling the page. */
  const landed = useRef<{ x: number; y: number } | null>(null);

  const drawn = useSpring(0, CLOSE);
  useFollow(chart, ({ top, height, view }) => {
    drawn.set(clamp((0.76 * view - top) / (height - 0.3 * view)));
    // Halfway up the slope the header is over more night than paper.
    const under = top + height * 0.6 < 36 ? 'night' : 'paper';
    if (section.current!.dataset.under !== under) section.current!.dataset.under = under;
  });
  const probe = useSpring(1, { stiffness: 420, damping: 38, mass: 0.6, restDelta: 0.0005 });

  const place = useCallback((at: number) => {
    const span = 100 - 2 * margin;
    const across = margin + clamp(at, 0, 1) * span;
    // The readout hangs from its right edge, which stops where it would leave the page.
    const edge = Math.max(across, breadth.current);
    // All of these are as large as the chart, so a percentage of them is one of it, and moving them costs no layout.
    tip.current!.style.transform = `translate3d(${across}%, 0, 0)`;
    stem.current!.style.transform = dot.current!.style.transform = `translate3d(0, ${heightAt(at)}%, 0)`;
    readout.current!.style.transform = `translate3d(${edge - 100}%, ${heightAt((edge - margin) / span) - 100}%, 0)`;
  }, [margin]);

  const draw = useCallback((at: number) => {
    // Past the last week the line runs on to the edge of the page.
    const across = margin + clamp(at, 0, 1) * (100 - 2 * margin) + clamp((at - 1) / OVERRUN, 0, 1) * margin;
    // The curtain slides off to the left and what is on it stays put, which the graphics card does by itself.
    curtain.current!.style.transform = `translate3d(${across - 100}%, 0, 0)`;
    drawing.current!.style.transform = `translate3d(${100 - across}%, 0, 0)`;
  }, [margin]);

  /** How far the line is drawn. Past 1 it runs on to the edge of the page. */
  const reach = useCallback(() => (reduced ? 1 : drawn.get()) * (1 + OVERRUN), [drawn, reduced]);

  useMotionValueEvent(drawn, 'change', () => {
    if (reduced || follows.current === 'keys') return;
    follows.current = 'line';
    draw(reach());
    place(reach());
    setWeek(weekAt(reach()));
  });
  useMotionValueEvent(probe, 'change', (at) => {
    if (follows.current !== 'line') place(at);
  });

  useEffect(() => {
    const box = chart.current!;
    const measure = () => {
      const page = column.current!;
      setMargin(((page.offsetLeft + parseFloat(getComputedStyle(page).paddingLeft)) / box.clientWidth) * 100);
      breadth.current = ((readout.current!.firstElementChild as HTMLElement).offsetWidth + 1) / box.clientWidth * 100;
      place(follows.current === 'line' ? reach() : probe.get());
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(readout.current!.firstElementChild!);
    draw(follows.current === 'keys' ? 1 + OVERRUN : reach());
    return () => observer.disconnect();
  }, [draw, place, probe, reach]);

  /** Says the week at once, and slides along the line to it. */
  const go = (at: number, by: 'pointer' | 'keys') => {
    if (follows.current === 'line') probe.jump(Math.min(1, reach()));
    follows.current = by;
    // The keyboard gets the whole line, however far the page is scrolled.
    draw(by === 'keys' ? 1 + OVERRUN : reach());
    if (reduced) probe.jump(at);
    else probe.set(at);
    setWeek(weekAt(at));
  };
  const point = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const across = ((event.clientX - box.left) / box.width) * 100;
    go(clamp(Math.round(((across - margin) / (100 - 2 * margin)) * last), 0, weekAt(reach())) / last, 'pointer');
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (landed.current) {
      const across = Math.abs(event.clientX - landed.current.x);
      if (across < 8 || across < Math.abs(event.clientY - landed.current.y)) return;
      landed.current = null;
    }
    point(event);
  };
  const release = () => {
    if (follows.current !== 'line') go(Math.min(1, reach()), 'pointer');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const to = { ArrowLeft: week - 1, ArrowDown: week - 1, ArrowRight: week + 1, ArrowUp: week + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    go(clamp(to, 0, last) / last, 'keys');
  };

  const value = points[week];
  return (
    <section id="progress" ref={section} className="progress" data-ground="paper" aria-labelledby="progress-title">
      <div className="progress-head wrap" ref={column}>
        <Title id="progress-title" lines={copy.headline} />
        <p className="lede">{copy.description}</p>
      </div>

      <div
        ref={chart}
        className="progress-chart"
        style={{ '--margin': `${margin}%` } as CSSProperties}
        role="slider"
        tabIndex={0}
        aria-label={`${copy.exercise}, ${copy.metric}, by week`}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={week + 1}
        aria-valuetext={`${copy.weekLabel} ${week + 1}: ${formatKg(value)} ${copy.unit}${records[week] ? `, ${copy.recordLabel}` : ''}`}
        onPointerDown={(event) => {
          landed.current = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null;
        }}
        onPointerMove={onPointerMove}
        onClick={point}
        // A week that was tapped stays until the page moves on.
        onPointerLeave={(event) => event.pointerType !== 'touch' && release()}
        onBlur={release}
        onKeyDown={onKeyDown}
      >
        <div className="progress-curtain" ref={curtain}>
          <div className="progress-drawn" ref={drawing}>
            <div className="progress-ground on-night" style={{ clipPath: ground }}>
              {rules.map((rule) => (
                <i key={rule} className="progress-rule" style={{ top: `${y(rule)}%` }}><span>{rule}</span></i>
              ))}
            </div>
            <svg className="progress-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {pieces.map(({ from, to, load }, i) => (
                <path key={i} d={`M${from.join(' ')}L${to.join(' ')}`} style={{ '--load': load } as CSSProperties} />
              ))}
            </svg>
            {points.map((point, i) => records[i] && (
              <i key={i} className="progress-record" style={{ left: `${x(i)}%`, top: `${y(point)}%` }} />
            ))}
            <dl className="progress-sums on-night">
              <div>
                <dd className="figure">+{formatKg(points[last] - points[0])} {copy.unit}</dd>
                <dt>{copy.changeLabel}</dt>
              </div>
              <div>
                <dd className="figure">{records.filter(Boolean).length}</dd>
                <dt>{copy.recordsLabel}</dt>
              </div>
            </dl>
          </div>
        </div>

        <ol className="progress-weeks on-night" aria-hidden="true">
          {points.map((_, i) => (
            <li key={i} style={{ left: `${x(i)}%` }} data-at={i === week || undefined}>{i ? i + 1 : `${copy.weekLabel} 1`}</li>
          ))}
        </ol>

        <i className="progress-tip" ref={tip}>
          <i className="progress-stem"><i ref={stem} /></i>
          <i className="progress-dot" ref={dot} />
        </i>
        <div className="progress-readout" ref={readout} aria-hidden="true">
          <div>
            <p className="progress-what">
              <span>{copy.exercise}, {copy.metric}</span>
              {records[week] && <strong className="stamp" key={week}>{copy.recordLabel}</strong>}
            </p>
            <p className="progress-value">
              <RollingFigure value={formatKg(value)} axes={axes(value)} />
              <span>{copy.unit}</span>
            </p>
          </div>
        </div>
      </div>
      <p className="sr-only">{copy.note}.</p>
    </section>
  );
}
