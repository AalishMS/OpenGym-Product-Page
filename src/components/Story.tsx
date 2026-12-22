import { useRef, useState, type CSSProperties, type RefObject } from 'react';
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from 'framer-motion';
import { config } from '../config';
import { typeAxes } from '../stage/plates';
import { useMedia } from '../useMedia';
import { AppMockup } from './AppMockup';
import { Device } from './Device';
import './Story.css';

const { chapters } = config.story;
const last = chapters.length - 1;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
/** 0 before `from`, 1 after `to`, eased in between. */
const step = (from: number, to: number, at: number) => {
  const t = clamp((at - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How the phone stands while each chapter is read, and which side it stands on. */
const POSES = [
  { side: 1, rx: 11, ry: -27, rz: 3 },
  { side: -1, rx: 9, ry: 26, rz: -3 },
  { side: 1, rx: 13, ry: -25, rz: 2.5 },
] as const;

/** Chapters turned so far. The phone goes round once at each edge, while no text is on screen. */
const turns = (at: number) => step(0.78, 1.2, at) + step(1.78, 2.2, at);

/** Reads one value of the poses at a point between them. */
const posed = (key: keyof (typeof POSES)[number]) => (at: number) => {
  const turned = turns(at);
  const i = Math.min(last - 1, Math.floor(turned));
  return POSES[i][key] + (POSES[i + 1][key] - POSES[i][key]) * (turned - i);
};
const side = posed('side');
const rx = posed('rx');
const ry = posed('ry');
const rz = posed('rz');

/** Apart while a chapter is being read, closed again before the phone turns. */
const lifted = (at: number) => {
  const local = at - Math.min(last, Math.max(0, Math.floor(at)));
  return step(0.2, 0.44, local) * (1 - step(0.62, 0.8, local));
};

/** One phone for all three chapters: it crosses the page and turns to its next screen on the way. */
function TurningPhone({ track }: { track: RefObject<HTMLElement | null> }) {
  const { scrollYProgress } = useScroll({ target: track, offset: ['start center', 'end center'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 190, damping: 32, mass: 0.5, restDelta: 0.00005 });
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);

  useMotionValueEvent(smooth, 'change', (value) => {
    const at = value * chapters.length;
    // The screen changes behind the phone's back.
    const now = Math.min(last, Math.max(0, Math.floor(at)));
    setChapter(now);
    setPlaying(at - now > 0.24);
  });

  const at = (read: (at: number) => number) => (value: number) => read(value * chapters.length);
  const yaw = (p: number) => ry(p) + turns(p) * 360 + (p - turns(p) - 0.5) * 9;
  const x = useTransform(smooth, at((p) => side(p) * 23));
  const left = useTransform(x, (value) => `${value}vw`);
  const back = useTransform(smooth, at((p) => -260 * Math.sin(Math.PI * (turns(p) % 1))));
  const pose = {
    rotateX: useTransform(smooth, at(rx)),
    rotateY: useTransform(smooth, at(yaw)),
    rotateZ: useTransform(smooth, at(rz)),
    '--lift': useTransform(smooth, at(lifted)),
  };
  const sheen = useTransform(smooth, at((p) => Math.sin((yaw(p) * Math.PI) / 180)));
  // Seen from above a turning phone is a line, so its shadow narrows as it comes edge on.
  const shadow = useTransform(smooth, at((p) => 0.25 + 0.75 * Math.abs(Math.cos((yaw(p) * Math.PI) / 180))));

  return (
    <>
      {/*
        Beside the phone, not inside it: layers that share a 3D space are cut
        along each other's planes, and Chromium loses some of the pieces.
      */}
      <motion.i className="story-shadow" style={{ x: left, scaleX: shadow }} />
      <motion.div className="story-phone" style={{ x: left, z: back }}>
        <Device solid pose={pose} sheen={sheen}>
          <AppMockup screen={chapters[chapter].screen} play={playing} />
        </Device>
      </motion.div>
    </>
  );
}

/** Each chapter's own phone, for screens with no room to stand one beside the text. */
function ChapterPhone({ index }: { index: number }) {
  const holder = useRef<HTMLDivElement>(null);
  // On the server, and with reduced motion, the phone stands still and its screen is finished.
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const [playing, setPlaying] = useState(false);
  const { scrollYProgress } = useScroll({ target: holder, offset: ['start end', 'end start'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 190, damping: 32, mass: 0.5, restDelta: 0.0002 });
  const turn = index % 2 ? -1 : 1;

  useMotionValueEvent(smooth, 'change', (value) => {
    if (value > 0.3 && value < 0.95) setPlaying(true);
    else if (value < 0.05) setPlaying(false);
  });

  const pose = {
    rotateX: useTransform(smooth, [0.1, 0.5, 0.9], [22, 7, 0]),
    rotateY: useTransform(smooth, [0.1, 0.5, 0.9], [-26 * turn, -15 * turn, 4 * turn]),
    rotateZ: useTransform(smooth, [0.1, 0.5, 0.9], [4 * turn, 2 * turn, 0]),
    '--lift': useTransform(smooth, (value) => step(0.3, 0.5, value) * (1 - step(0.66, 0.84, value))),
  };

  return (
    <div className="story-inline" ref={holder}>
      <Device pose={plays ? pose : undefined}>
        <AppMockup screen={chapters[index].screen} play={plays ? playing : undefined} />
      </Device>
    </div>
  );
}

export function Story() {
  const { headline, description } = config.story;
  const track = useRef<HTMLDivElement>(null);
  // Must match the query in Story.css that lays this version out.
  const pinned = useMedia('(min-width: 1000px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');

  return (
    <section id="features" className="story" data-ground="paper" aria-labelledby="story-title">
      <div className="story-intro wrap">
        <h2 id="story-title" className="title title--loads">
          {headline.map((line) => <span key={line}>{line}</span>)}
        </h2>
        <p className="lede">{description}</p>
      </div>

      <div className="story-track" ref={track}>
        <div className="story-stage" aria-hidden="true">
          {pinned && <TurningPhone track={track} />}
        </div>
        {chapters.map((chapter, i) => (
          <article key={chapter.id} className="story-chapter wrap">
            <div className="story-text">
              <h3
                className="title title--loads"
                style={{ fontVariationSettings: typeAxes(chapter.kg) } as CSSProperties}
              >
                {chapter.title.map((line) => <span key={line}>{line}</span>)}
              </h3>
              <p className="lede">{chapter.description}</p>
            </div>
            <ChapterPhone index={i} />
          </article>
        ))}
      </div>
    </section>
  );
}
