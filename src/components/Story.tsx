import { useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref, type RefObject } from 'react';
import { useMotionValueEvent, useSpring, type MotionValue } from 'framer-motion';
import { config } from '../config';
import { CLOSE, clamp, ease, useFollow, useFollowed, type Place } from '../follow';
import { holdAt, holdPage, isHeld, isPassing, onRelease } from '../hold';
import { typeAxes } from '../stage/plates';
import { OPENS } from '../stage/shots';
import { useMedia } from '../useMedia';
import { AppMockup } from './AppMockup';
import { Device, type DeviceHandle, type Pose } from './Device';
import { Title } from './Title';
import './Story.css';

const { chapters } = config.story;
const last = chapters.length - 1;

/**
 * How many steps of scrolling the phone is pinned for, and how many of them are
 * the first chapter's. The others take one each. site.css sets how long a step
 * is, and these two lengths from it.
 */
const STEPS = 3.25;
const FIRST = 1.25;

/** Which chapter the page is at, with the halves between them where one changes to the next. */
const chapterAt = ({ top, height, view }: Place) => (-top * STEPS) / Math.max(1, height - view) + 0.5 - FIRST;

/** The middle of a chapter's stretch of the track, in steps from its top. */
const homeOf = (chapter: number) => (chapter ? FIRST + chapter - 0.5 : FIRST / 2);

/** How far past halfway the page has to go, in chapters, before the phone turns. */
const SLACK = 0.03;

/**
 * Which chapter the phone shows, going by the one it showed before. It changes
 * a little past halfway between two chapters, so a page left near the halfway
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

/** Turns the phone in about three quarters of a second and never swings past the next chapter. */
const TURN = { stiffness: 80, damping: 18, mass: 1, restDelta: 0.0005, restSpeed: 0.005 } as const;

/** How near its chapter the phone has to be, in chapters, for its turn to look done. What is left takes half as long again, and should not swallow a click. */
const DONE = 0.01;

/** How far into the hero's dive the page goes to its first chapter: the hero's words are gone by then, and the phone is not there yet. */
const UNSEEN = 0.4;

/** From how far into the hero's dive the first text slides in: with the last of it, once the cap has the screen. */
const SLIDES = 0.88;

/** How far a text travels as it comes and as it goes, in hundredths of the screen's height. */
const TRAVEL = 6;

/**
 * `at` is where the page is and `turn` is how far the phone has turned, both in
 * chapters. `dive` is how far the hero's camera has come, from 0 to 1: the phone
 * comes up to meet it. `settled` is whether the phone has nothing left to do.
 */
function poseAt(at: number, turn: number, dive: number, settled: boolean): Pose & { side: number; turned: number } {
  // It goes round once from each chapter to the next.
  const turned = clamp(turn, 0, last);
  const i = Math.min(last - 1, Math.floor(turned));
  const between = (key: 'side' | 'rx' | 'ry' | 'rz') => POSES[i][key] + (POSES[i + 1][key] - POSES[i][key]) * (turned - i);
  const away = 1 - ease(OPENS, 1, dive);
  // Measured from where the phone is, not from the nearest chapter: that changes at once halfway, and the phone would jump.
  const near = clamp(at - turned, -0.6, 0.6);
  return {
    // It comes up in the middle of the opening and steps aside for the text.
    side: between('side') * (1 - 0.9 * away),
    turned,
    rx: between('rx') + away * 14,
    ry: between('ry') + turned * 360 + near * 9 - away * 46,
    rz: between('rz'),
    z: -350 * Math.sin(Math.PI * (turned % 1)) - away * 1500,
    // Apart while a chapter is read, and closed for as long as the phone turns.
    apart: settled,
  };
}

/**
 * One phone for all three chapters: it crosses the page and turns to its next
 * screen on the way. Scrolling only chooses the chapter. The turn is timed, so
 * it always finishes, wherever the page stops. The page is held meanwhile, at the
 * middle of the chapter it turns to, so every chapter is as far from the next and
 * none is skipped. The texts are pinned with the phone, and each comes and goes
 * with the turn. The first of them, and the phone itself, arrive with the hero's
 * `dive`. `onArrive` hears which text has come.
 */
function TurningPhone({ track, texts, dive, onArrive }: {
  track: RefObject<HTMLElement | null>;
  texts: RefObject<(HTMLElement | null)[]>;
  dive: MotionValue<number>;
  onArrive: (chapter: number) => void;
}) {
  const [chapter, setChapter] = useState(0);
  const [playing, setPlaying] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLElement>(null);
  const device = useRef<DeviceHandle>(null);
  const read = useFollowed(track, chapterAt);
  const at = useSpring(read, CLOSE);
  const turn = useSpring(0, TURN);
  /** The chapter the phone is turning to or stands at, once the page has been read. */
  const chosen = useRef<number | null>(null);
  /** Lets the page scroll again, while it is held for a turn. */
  const letGo = useRef<(() => void) | null>(null);
  /** How far the dive had come before. */
  const dived = useRef(dive.get());
  /** What each text was last given. */
  const shown = useRef<string[]>([]);
  /** The chapter that was last on the screen, and whether it played. */
  const played = useRef({ chapter: 0, playing: false });

  /**
   * A text is there while the phone stands at its chapter, and gone once the
   * phone is halfway to another. It comes up from below and goes on upward, and
   * the other way round when the page goes back.
   */
  const showTexts = (turned: number) => {
    const landed = ease(SLIDES, 1, dive.get());
    texts.current.forEach((text, i) => {
      if (!text) return;
      const gone = ease(0, 0.5, Math.abs(turned - i));
      const down = Math.sign(i - turned) * gone + (i ? 0 : 1 - landed);
      const opacity = ((1 - gone) * (i ? 1 : landed)).toFixed(3);
      const transform = Math.abs(down) < 0.001 ? 'none' : `translateY(${(clamp(down, -1, 1) * TRAVEL).toFixed(3)}svh)`;
      if (shown.current[i] === opacity + transform) return;
      shown.current[i] = opacity + transform;
      Object.assign(text.style, { opacity, transform });
    });
  };

  const stand = () => {
    const through = dive.get();
    const now = clamp(Math.round(turn.get()), 0, last);
    const off = Math.abs(turn.get() - now);
    const settled = now === (chosen.current ?? now) && off < 0.02 && (now > 0 || through > 0.999);
    const { side, turned, ...pose } = poseAt(at.get(), turn.get(), through, settled);
    device.current?.pose(pose);
    showTexts(turned);
    texts.current.forEach((text, i) => text?.toggleAttribute('data-shown', i === now));
    // Its title takes its load once the text is well on its way in.
    if (off < 0.3 && (now > 0 || through > 0.95)) onArrive(now);
    const across = `translate3d(${(side * 23).toFixed(2)}vw, 0, 0)`;
    holder.current!.style.transform = across;
    // Seen from above a turning phone is a line, so its shadow narrows as it comes edge on.
    const width = 0.25 + 0.75 * Math.abs(Math.cos((pose.ry! * Math.PI) / 180));
    shadow.current!.style.transform = `${across} scaleX(${width.toFixed(3)})`;
    // The screen changes behind the phone's back.
    setChapter(now);
    // A screen starts as the turn to it ends, whichever way it came. The first also waits for the dive to end.
    // One that plays goes on until the phone has turned its back or is far off, so nobody sees its figures drop to nothing.
    const keeps = played.current.playing && played.current.chapter === now;
    const plays = (off < 0.06 || keeps) && (now > 0 || through > (keeps ? OPENS : 0.98));
    played.current = { chapter: now, playing: plays };
    setPlaying(plays);
  };
  useMotionValueEvent(at, 'change', stand);
  useMotionValueEvent(turn, 'change', stand);
  useMotionValueEvent(dive, 'change', stand);
  /** Where the page is at the middle of a chapter, or null while it is outside the story, where not everything is pinned. */
  const placeOf = (to: number) => {
    const { top, height } = track.current!.getBoundingClientRect();
    const length = height - document.documentElement.clientHeight;
    return top > 0 || -top > length ? null : window.scrollY + top + (homeOf(to) * length) / STEPS;
  };

  /** Turns to the chapter the page is at. One turn at a time: until the page is let go, it stays with the last. */
  const choose = () => {
    const was = chosen.current;
    if (was === null) {
      // Someone who arrives further down the page finds the phone already turned.
      chosen.current = clamp(Math.round(read.get()), 0, last);
      turn.jump(chosen.current);
      return;
    }
    if (isHeld() && !isPassing()) return;
    const now = shownAt(read.get(), was);
    if (now === was) return;
    chosen.current = now;
    // A jump goes on to where it was sent. Outside the story, or with the phone there already, there is nothing to wait for.
    const home = isPassing() || turn.get() === now ? null : placeOf(now);
    if (home !== null) {
      letGo.current = holdPage();
      // At once, and not when the phone is there: it leans with the page, and this way that is part of its turn.
      if (dive.get() === 1) holdAt(home);
    }
    turn.set(now);
    if (home === null) letGo.current?.();
  };
  useMotionValueEvent(read, 'change', choose);
  useMotionValueEvent(turn, 'change', (turned) => {
    if (Math.abs(turned - chosen.current!) < DONE) letGo.current?.();
  });
  useMotionValueEvent(dive, 'change', (through) => {
    const leaves = dived.current < UNSEEN && through >= UNSEEN;
    dived.current = through;
    if (!leaves || !isHeld() || isPassing()) return;
    const home = placeOf(chosen.current ?? 0);
    if (home !== null) holdAt(home);
  });
  useEffect(() => {
    // Where the page is decides: something may have sent it elsewhere while it was held.
    const forget = onRelease(choose);
    return () => {
      forget();
      letGo.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `choose` only uses refs and motion values
  }, []);
  useEffect(() => {
    // Nothing has moved yet, so the texts go by where the page is, or the wrong one would show for a frame.
    const { top, height } = track.current!.getBoundingClientRect();
    showTexts(clamp(Math.round(chapterAt({ top, height, view: document.documentElement.clientHeight })), 0, last));
    const given = [...texts.current];
    return () => {
      // The other layouts have a phone for every text, and show them all.
      for (const text of given) {
        text?.style.removeProperty('opacity');
        text?.style.removeProperty('transform');
        text?.removeAttribute('data-shown');
      }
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
        <Device pose={poseAt(0, 0, 1, false)} ref={device}>
          <AppMockup screen={chapters[chapter].screen} play={playing} />
        </Device>
      </div>
    </>
  );
}

/** How a chapter's own phone stands where nothing moves. */
const atRest = (turn: number): Pose => ({ rx: 5, ry: turn * -14, rz: turn });

/**
 * Each chapter's own phone, for screens with no room to stand one beside the
 * text. Where it is on the screen follows from its `chapter`, because the `pin`
 * that holds them both may stand still while the chapter scrolls. It does not
 * play yet while it is `held`, under the hero.
 */
function ChapterPhone({ index, chapter, pin, held }: {
  index: number;
  chapter: RefObject<HTMLElement | null>;
  pin: RefObject<HTMLElement | null>;
  held: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const device = useRef<DeviceHandle>(null);
  // On the server, and with reduced motion, the phone stands still and its screen is finished.
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const [playing, setPlaying] = useState(false);
  const sizes = useRef({ phone: 0, pin: 0 });
  useFollow(holder, ({ height }) => (sizes.current.phone = height));
  useFollow(pin, ({ height }) => (sizes.current.pin = height));
  /** 0 as it comes up over the bottom of the screen, 1 as it leaves over the top. */
  const read = useFollowed(chapter, ({ top, height, view }) => {
    const { phone, pin: pinned } = sizes.current;
    const stands = height - pinned;
    // The phone is the last thing in the pin, and the pin has come this far down its chapter.
    const bottom = top + pinned + clamp(-top, 0, stands);
    return (view - bottom + phone) / (view + phone);
  });
  const at = useSpring(read, CLOSE);
  const turn = index % 2 ? -1 : 1;
  /** The hero opens right onto the first one, so that need not come up the screen first. */
  const sooner = index ? 0 : 0.2;

  const poseOf = (value: number): Pose => ({
    rx: 22 - 15 * ease(0.1, 0.5, value) - 7 * ease(0.5, 0.9, value),
    ry: turn * (-30 + 14 * ease(0.1, 0.5, value) + 20 * ease(0.5, 0.9, value)),
    rz: turn * 2 * (1 - ease(0.4, 0.9, value)),
    apart: !held && value > 0.34 - sooner && value < 0.74,
  });
  const stand = (value: number) => {
    if (!plays) return;
    device.current?.pose(poseOf(value));
    if (!held && value > 0.28 - sooner && value < 0.95) setPlaying(true);
    else if (value < 0.05) setPlaying(false);
  };
  useMotionValueEvent(at, 'change', stand);
  // Motion can be switched on or off while the page is open, and the hero may open onto it.
  useEffect(() => {
    if (plays) stand(at.get());
    else device.current?.pose(atRest(turn));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `stand` only changes with these
  }, [plays, held, turn, at]);

  return (
    <div className="story-inline" ref={holder}>
      <Device pose={plays ? poseOf(0) : atRest(turn)} ref={device}>
        <AppMockup screen={chapters[index].screen} play={plays ? playing : undefined} />
      </Device>
    </div>
  );
}

function Chapter({ index, held, textRef }: {
  index: number;
  /** Whether it is still hidden, and waits with its title's load and its phone. */
  held: boolean;
  textRef: (text: HTMLElement | null) => void;
}) {
  const article = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const chapter = chapters[index];
  return (
    <article className="story-chapter" style={{ '--i': index } as CSSProperties} ref={article}>
      <div className="story-pin wrap" ref={pin}>
        <div className="story-text" ref={textRef}>
          <Title
            as={index ? 'h3' : 'h2'}
            id={index ? undefined : 'story-title'}
            lines={chapter.title}
            style={{ '--cut': typeAxes(chapter.kg) } as CSSProperties}
            held={held}
          />
          <p className="lede">{chapter.description}</p>
        </div>
        <ChapterPhone index={index} chapter={article} pin={pin} held={held} />
      </div>
    </article>
  );
}

/** `ref` is the section itself, which the hero opens onto, and `dive` is how far the hero's camera has come, from 0 to 1. */
export function Story({ ref, dive }: { ref?: Ref<HTMLElement>; dive: MotionValue<number> }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const texts = useRef<(HTMLElement | null)[]>([]);
  useImperativeHandle(ref, () => section.current!);
  // Must match the query in Story.css that lays this version out.
  const pinned = useMedia('(min-width: 1000px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');
  /** The chapters whose text someone has had in front of them, one bit each. */
  const [arrived, setArrived] = useState(0);
  const onArrive = useCallback((chapter: number) => setArrived((before) => before | (1 << chapter)), []);
  // The first lies under the hero at every size, and a title that is on the screen there has not been seen yet.
  useMotionValueEvent(dive, 'change', (through) => {
    if (through > 0.95) onArrive(0);
  });

  return (
    <section className="story" data-ground="paper" aria-labelledby="story-title" ref={section}>
      <i id="features" className="story-door" />
      <div className="story-track" ref={track}>
        <div className="story-rail" aria-hidden="true">
          <div className="story-stage">{pinned && <TurningPhone track={track} texts={texts} dive={dive} onArrive={onArrive} />}</div>
        </div>
        {chapters.map((chapter, i) => (
          <Chapter
            key={chapter.id}
            index={i}
            held={(pinned || i === 0) && !(arrived & (1 << i))}
            textRef={(text) => { texts.current[i] = text; }}
          />
        ))}
      </div>
    </section>
  );
}
