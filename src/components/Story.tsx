import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref, type RefObject } from 'react';
import { useMotionValueEvent, useSpring, type MotionValue } from 'framer-motion';
import { config } from '../config';
import { CLOSE, clamp, ease, useFollowed } from '../follow';
import { typeAxes } from '../stage/plates';
import { useMedia } from '../useMedia';
import { AppMockup } from './AppMockup';
import { Device, type DeviceHandle, type Pose } from './Device';
import { Title } from './Title';
import './Story.css';

const { chapters } = config.story;
const last = chapters.length - 1;

/** How many screens tall each chapter is where the phone is pinned. Its text stands in the middle of it. */
const SCREENS = [1.4, 1, 1] as const;
/** The middle of each chapter, in screens from the top of the first. */
const MIDDLES = SCREENS.map((height, i) => SCREENS.slice(0, i).reduce((sum, each) => sum + each, 0) + height / 2);

/** Which chapter is in the middle of the screen: 0 at the first one's text, 1 at the next one's. */
const chapterAt = (middle: number) => {
  let i = 0;
  while (i < last - 1 && middle > MIDDLES[i + 1]) i++;
  return i + (middle - MIDDLES[i]) / (MIDDLES[i + 1] - MIDDLES[i]);
};

/** How far past halfway the page has to go, in chapters, before the phone turns. */
const SLACK = 0.03;

/**
 * Which chapter the phone shows, going by the one it showed before. It changes
 * a little past halfway between two texts, so a page left near the halfway
 * point cannot flicker between them.
 */
const shownAt = (at: number, was: number) => {
  let now = was;
  while (now < last && at > now + 0.5 + SLACK) now++;
  while (now > 0 && at < now - 0.5 - SLACK) now--;
  return now;
};

/** How the phone stands while each chapter is read, and which side it stands on. */
const POSES = [
  { side: 1, rx: 9, ry: -29, rz: 2.5 },
  { side: -1, rx: 8, ry: 28, rz: -2.5 },
  { side: 1, rx: 11, ry: -27, rz: 2 },
] as const;

/** The first chapter is where the hero's dive comes out, so the phone comes up to meet it. */
const ARRIVES = [-0.17, 0.02] as const;

/** Brings the phone up in about a second, at the pace of the camera, when the dive finishes by itself. */
const CARRY = { stiffness: 36, damping: 12, mass: 1, restDelta: 0.0005, restSpeed: 0.005 } as const;

/** Turns the phone in about three quarters of a second and never swings past the next chapter. */
const TURN = { stiffness: 80, damping: 18, mass: 1, restDelta: 0.0005, restSpeed: 0.005 } as const;

/**
 * `at` is where the page is and `turn` is how far the phone has turned, both in
 * chapters. `dives` is whether the hero has a bar to dive into. Without one the
 * phone simply stands there. `carried` is how far a dive that finishes by itself
 * has brought the phone up, from 0 to 1, whatever the page says.
 */
function poseAt(at: number, turn: number, dives: boolean, carried = 0): Pose & { side: number; turned: number } {
  // It goes round once from each chapter to the next.
  const turned = clamp(turn, 0, last);
  const i = Math.min(last - 1, Math.floor(turned));
  const between = (key: 'side' | 'rx' | 'ry' | 'rz') => POSES[i][key] + (POSES[i + 1][key] - POSES[i][key]) * (turned - i);
  const away = dives ? (1 - ease(...ARRIVES, at)) * (1 - carried) : 0;
  // Measured from where the phone is, not from the nearest text: that changes at once halfway, and the phone would jump.
  const near = clamp(at - turned, -0.6, 0.6);
  const shown = Math.round(turned);
  const settled = Math.abs(turned - shown) < 0.02;
  return {
    // It comes up in the middle of the opening and steps aside for the text.
    side: between('side') * (1 - 0.9 * away),
    turned,
    rx: between('rx') + away * 14,
    ry: between('ry') + turned * 360 + near * 9 - away * 46,
    rz: between('rz'),
    z: -350 * Math.sin(Math.PI * (turned % 1)) - away * 1500,
    // Apart while a chapter is read, and closed for as long as the phone turns.
    apart: settled && (at > last || (near > (shown === 0 ? -0.005 : -0.18) && near < 0.2)),
  };
}

/**
 * One phone for all three chapters: it crosses the page and turns to its next
 * screen on the way. Scrolling only chooses the chapter. The turn is timed, so
 * it always finishes, wherever the page stops. Each chapter's text comes and
 * goes with it: near halfway one of the texts is on the side where the phone
 * stands, and would lie across it. The phone comes up with the page, or with the
 * dive when that is held open.
 */
function TurningPhone({ track, texts, heldOpen }: {
  track: RefObject<HTMLElement | null>;
  texts: RefObject<(HTMLElement | null)[]>;
  heldOpen: MotionValue<number>;
}) {
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLElement>(null);
  const device = useRef<DeviceHandle>(null);
  const read = useFollowed(track, ({ top, view }) => chapterAt((view / 2 - top) / view));
  const at = useSpring(read, CLOSE);
  const turn = useSpring(0, TURN);
  const carried = useSpring(heldOpen, CARRY);
  /** The chapter the phone is turning to or stands at, once the page has been read. */
  const chosen = useRef<number | null>(null);
  /** The opacity each text was last given. */
  const shown = useRef<string[]>([]);
  /** The chapter that was last on the screen, and whether it played. */
  const played = useRef({ chapter: 0, playing: false });

  /** A text is there while the phone stands at its chapter, and gone once the phone is halfway to another. */
  const showTexts = (turned: number) => {
    texts.current.forEach((text, i) => {
      const opacity = 1 - ease(0, 0.5, Math.abs(turned - i));
      const seen = opacity > 0.999 ? '' : opacity.toFixed(3);
      if (text && shown.current[i] !== seen) text.style.opacity = seen;
      shown.current[i] = seen;
    });
  };

  const stand = () => {
    const value = at.get();
    const hero = track.current!.closest('.story')!.previousElementSibling as HTMLElement;
    const { side, turned, ...pose } = poseAt(value, turn.get(), !('still' in hero.dataset), carried.get());
    device.current?.pose(pose);
    showTexts(turned);
    const across = `translate3d(${(side * 23).toFixed(2)}vw, 0, 0)`;
    holder.current!.style.transform = across;
    // Seen from above a turning phone is a line, so its shadow narrows as it comes edge on.
    const width = 0.25 + 0.75 * Math.abs(Math.cos((pose.ry! * Math.PI) / 180));
    shadow.current!.style.transform = `${across} scaleX(${width.toFixed(3)})`;
    // The screen changes behind the phone's back.
    const now = Math.min(last, Math.round(turned));
    setChapter(now);
    // A screen starts as the turn to it ends, whichever way it came. The first also waits for the phone to come up.
    // One that plays goes on until the phone has turned its back, so nobody sees its figures drop to nothing.
    const arrived = Math.abs(turned - now) < 0.06;
    const keeps = played.current.playing && played.current.chapter === now;
    const plays = (arrived || keeps) && (now > 0 || value > -0.16 || carried.get() > 0.5);
    played.current = { chapter: now, playing: plays };
    setPlaying(plays);
  };
  useMotionValueEvent(at, 'change', stand);
  useMotionValueEvent(turn, 'change', stand);
  useMotionValueEvent(carried, 'change', stand);
  useMotionValueEvent(read, 'change', (value) => {
    const was = chosen.current;
    chosen.current = was === null ? clamp(Math.round(value), 0, last) : shownAt(value, was);
    // Someone who arrives further down the page finds the phone already turned.
    if (was === null) turn.jump(chosen.current);
    else if (chosen.current !== was) turn.set(chosen.current);
  });
  useEffect(() => {
    // Nothing has moved yet, so the texts go by where the page is, or the wrong one would show for a frame.
    const { top } = track.current!.getBoundingClientRect();
    const view = document.documentElement.clientHeight;
    showTexts(clamp(Math.round(chapterAt((view / 2 - top) / view)), 0, last));
    const given = [...texts.current];
    return () => {
      // The other layouts have a phone for every text, and show them all.
      for (const text of given) text?.style.removeProperty('opacity');
      shown.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `showTexts` only uses refs
  }, [track, texts]);

  return (
    <>
      {/*
        Beside the phone, not inside it: layers that share a 3D space are cut
        along each other's planes, and Chromium loses some of the pieces.
      */}
      <i className="story-shadow" ref={shadow} />
      <div className="story-phone" ref={holder}>
        <Device pose={poseAt(0, 0, false)} ref={device}>
          <AppMockup screen={chapters[chapter].screen} play={playing} />
        </Device>
      </div>
    </>
  );
}

/** How a chapter's own phone stands where nothing moves. */
const atRest = (turn: number): Pose => ({ rx: 5, ry: turn * -14, rz: turn });

/** Each chapter's own phone, for screens with no room to stand one beside the text. */
function ChapterPhone({ index }: { index: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const device = useRef<DeviceHandle>(null);
  // On the server, and with reduced motion, the phone stands still and its screen is finished.
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const [playing, setPlaying] = useState(false);
  /** 0 as it comes up over the bottom of the screen, 1 as it leaves over the top. */
  const read = useFollowed(holder, ({ top, height, view }) => (view - top) / (view + height));
  const at = useSpring(read, CLOSE);
  const turn = index % 2 ? -1 : 1;

  const poseOf = (value: number): Pose => ({
    rx: 22 - 15 * ease(0.1, 0.5, value) - 7 * ease(0.5, 0.9, value),
    ry: turn * (-30 + 14 * ease(0.1, 0.5, value) + 20 * ease(0.5, 0.9, value)),
    rz: turn * 2 * (1 - ease(0.4, 0.9, value)),
    apart: value > 0.34 && value < 0.74,
  });
  const stand = (value: number) => {
    if (!plays) return;
    device.current?.pose(poseOf(value));
    if (value > 0.28 && value < 0.95) setPlaying(true);
    else if (value < 0.05) setPlaying(false);
  };
  useMotionValueEvent(at, 'change', stand);
  // Motion can be switched on or off while the page is open.
  useEffect(() => {
    device.current?.pose(plays ? poseOf(at.get()) : atRest(turn));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `poseOf` only changes with `turn`
  }, [plays, turn, at]);

  return (
    <div className="story-inline" ref={holder}>
      <Device pose={plays ? poseOf(0) : atRest(turn)} ref={device}>
        <AppMockup screen={chapters[index].screen} play={plays ? playing : undefined} />
      </Device>
    </div>
  );
}

/** `ref` is the section itself, which the hero opens onto, and `heldOpen` is 1 while the hero holds it open. */
export function Story({ ref, heldOpen }: { ref?: Ref<HTMLElement>; heldOpen: MotionValue<number> }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const texts = useRef<(HTMLElement | null)[]>([]);
  useImperativeHandle(ref, () => section.current!);
  // Must match the query in Story.css that lays this version out.
  const pinned = useMedia('(min-width: 1000px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');

  return (
    <section className="story" data-ground="paper" aria-labelledby="story-title" ref={section}>
      <i id="features" className="story-door" />
      <div className="story-track" ref={track}>
        <div className="story-rail" aria-hidden="true">
          <div className="story-stage">{pinned && <TurningPhone track={track} texts={texts} heldOpen={heldOpen} />}</div>
        </div>
        {chapters.map((chapter, i) => (
          <article key={chapter.id} className="story-chapter wrap" style={{ '--screens': SCREENS[i] } as CSSProperties}>
            <div className="story-text" ref={(text) => { texts.current[i] = text; }}>
              <Title
                as={i ? 'h3' : 'h2'}
                id={i ? undefined : 'story-title'}
                lines={chapter.title}
                style={{ '--cut': typeAxes(chapter.kg) } as CSSProperties}
              />
              <p className="lede">{chapter.description}</p>
            </div>
            <ChapterPhone index={i} />
          </article>
        ))}
      </div>
    </section>
  );
}
