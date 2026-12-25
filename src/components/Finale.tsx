import { useCallback, useEffect, useRef, useState } from 'react';
import { useInView, useMotionValueEvent, useSpring } from 'framer-motion';
import { clamp, useFollowed } from '../follow';
import type { Barbell } from '../stage/barbell';
import { PLATE_SIZE, formatKg, platesPerSide, typeAxes } from '../stage/plates';
import { FINALE, FINALE_SHAFT, frame } from '../stage/shots';
import { useReleaseData } from '../releaseContext';
import { useReducedMotion } from '../useReducedMotion';
import { topSet } from '../records';
import { metresScrolled, trackScrolling, useVisit } from '../visit';
import { BarStage } from './BarStage';
import { BarStill } from './BarStill';
import { DownloadIcon } from './DownloadIcon';
import { Title } from './Title';
import './Finale.css';

/** The slack comes out first and slowly; then the bar breaks from the floor and speeds up to lockout. */
const pull = (progress: number) => {
  const slack = clamp(progress / 0.2);
  const drive = clamp((progress - 0.14) / 0.72);
  return 0.045 * slack + 0.955 * drive * drive * (3 - 2 * drive);
};

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The visit, summed up the way the app sums up a workout: best lift first. */
function Summary() {
  const { config } = useReleaseData();
  const copy = config.finale.summary;
  const { load, sets, record } = useVisit();
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [{ seconds, metres }, setTally] = useState({ seconds: 0, metres: 0 });

  useEffect(trackScrolling, []);
  useEffect(() => {
    if (!inView) return;
    const count = () => setTally({ seconds: Math.floor(performance.now() / 1000), metres: metresScrolled() });
    count();
    const timer = window.setInterval(count, 1000);
    return () => window.clearInterval(timer);
  }, [inView]);

  const best = record ?? topSet(sets);
  return (
    <div className="finale-summary" ref={box}>
      <h3>{copy.title}</h3>
      <dl>
        <div>
          <dt>{best ? copy.bestLabel : copy.barLabel}</dt>
          <dd className="figure" style={{ fontVariationSettings: typeAxes(best?.weight ?? load) }}>
            {best ? `${formatKg(best.weight)} × ${best.reps}` : `${formatKg(load)} kg`}
            {record && <strong className="stamp">{copy.recordLabel}</strong>}
          </dd>
        </div>
        <div>
          <dt>{copy.setsLabel}</dt>
          <dd className="figure">{sets.length || <a className="link" href="#demo">{copy.noSets}</a>}</dd>
        </div>
        <div>
          <dt>{copy.timeLabel}</dt>
          <dd className="figure">{clock(seconds)}</dd>
        </div>
        <div>
          <dt>{copy.distanceLabel}</dt>
          <dd className="figure">{metres.toFixed(1)} m</dd>
        </div>
      </dl>
    </div>
  );
}

export function Finale() {
  const { config } = useReleaseData();
  const { finale: copy, hero, links, installation } = config;
  const { load } = useVisit();
  const reduced = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const hung = useRef<HTMLDivElement>(null);
  const stage = useRef<Barbell | null>(null);
  const near = useInView(section, { once: true, margin: '120% 0px' });
  // Without a live bar there is nothing to lift, and the section is one plain screen.
  const [still, setStill] = useState(false);

  // It starts to give a little before the scene has the whole screen.
  const asked = useFollowed(section, ({ top, height, view }) => clamp((0.12 * view - top) / (height - 0.88 * view)));
  // A heavier bar answers more slowly, but none of them swings.
  const mass = 0.6 + load / 260;
  const effort = useSpring(asked, { stiffness: 520, damping: 2 * Math.sqrt(520 * mass), mass, restDelta: 0.0004 });

  const lift = useCallback((progress: number) => stage.current?.setLift(reduced ? 1 : pull(progress)), [reduced]);
  useMotionValueEvent(effort, 'change', lift);

  const stand = useCallback(() => {
    const live = stage.current;
    if (!live) return;
    live.load(load, { instant: true });
    const [heaviest] = platesPerSide(load);
    live.setFloor(FINALE_SHAFT - (heaviest ? PLATE_SIZE[heaviest].radius : 0.03));
    live.look(FINALE[frame(window.innerWidth, window.innerHeight)], { cut: true });
    lift(effort.get());
  }, [load, lift, effort]);
  useEffect(stand, [stand]);
  useEffect(() => {
    window.addEventListener('resize', stand, { passive: true });
    return () => window.removeEventListener('resize', stand);
  }, [stand]);

  const onReady = (ready: Barbell | null) => {
    stage.current = ready;
    if (!ready) setStill(true);
    stand();
  };

  /** What hangs from the bar is wherever the bar was drawn, not where scrolling says it should be. */
  const onDraw = (live: Barbell) => {
    const { shaft, lockout } = live.hang();
    // Seen from above, the plates reach lower on the screen while they are on the floor.
    hung.current!.style.translate = `0 ${((shaft - lockout) * 112).toFixed(2)}cqh`;
  };

  return (
    <section ref={section} className="finale" data-ground="accent" data-still={still || undefined} aria-labelledby="finale-title">
      <div className="finale-scene">
        <Title id="finale-title" lines={copy.headline} className="wrap" />
        <div className="finale-stage">
          {near && !still && <BarStage onReady={onReady} onDraw={onDraw} onLeave={() => (stage.current = null)} />}
          {still && <BarStill name="finale" />}
          <noscript><BarStill name="finale" /></noscript>
        </div>
        <div className="finale-hung wrap" ref={hung}>
          <div className="finale-action">
            <a className="btn btn-solid btn-drop" href={links.download} target="_blank" rel="noopener noreferrer">
              {hero.downloadLabel}
              <DownloadIcon />
            </a>
            <a className="link" href="#installation">{installation.linkLabel}</a>
            <p>{hero.versionLabel} {hero.versionShort}<span className="finale-more">. {copy.note}</span></p>
          </div>
          <Summary />
        </div>
      </div>
    </section>
  );
}
