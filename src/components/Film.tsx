import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { config } from '../config';
import { clamp, ease, useFollow, whenCalm } from '../follow';
import { useMedia } from '../useMedia';
import './Film.css';

const { film: copy } = config;

type Phase = 'waiting' | 'playing' | 'paused' | 'ended';

/** Someone who is saving data gets the picture, and the film when they ask for it. */
const isSaving = () => Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);

const ICONS = {
  play: 'M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L9.6 4.3c-.7-.4-1.6.1-1.6.9Z',
  pause: 'M7 4.5h3.2v15H7zM13.8 4.5H17v15h-3.2z',
  again: 'M12 5.5V1.8L6.6 6.4 12 11V7.6a5.7 5.7 0 1 1-5.6 6.9H4.2A7.9 7.9 0 1 0 12 5.5Z',
  sound: 'M4 9.2v5.6h3.6L12.8 19V5L7.6 9.2H4ZM15.2 8.4a5 5 0 0 1 0 7.2l1.3 1.4a7 7 0 0 0 0-10l-1.3 1.4Z',
  muted: 'M4 9.2v5.6h3.6L12.8 19V5L7.6 9.2H4ZM21 9.9 19.6 8.5l-2.1 2.1-2.1-2.1L14 9.9l2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1L21 9.9Z',
};

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

/**
 * The film (film/README.md says how it is made). It starts without sound for
 * whoever stops at it, and with sound for whoever asks. The server sends its
 * picture, which is also all there is until it plays.
 */
export function Film() {
  const section = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<HTMLElement>(null);
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  // Must match the query in Film.css, and the one its picture is chosen by.
  const tall = useMedia(copy.tall.media);
  const cut = tall ? copy.tall : copy.wide;
  const [near, setNear] = useState(false);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [sound, setSound] = useState(false);
  /** False while nothing has moved for a moment and the film has the screen to itself. */
  const [handled, setHandled] = useState(true);
  /** Whether it may start and stop by itself: until someone takes over. */
  const auto = useRef(true);
  /** On its way here from a link, when it plays before it is in view. */
  const coming = useRef(false);
  const inView = useRef(false);
  /** Whether it has the screen, or would if it ran. */
  const fills = useRef(false);
  const calm = useRef<(() => void) | null>(null);
  const idle = useRef(0);

  const start = useCallback((loud: boolean) => {
    const film = video.current;
    if (!film) return;
    film.muted = !loud;
    film.play().catch(() => {
      // Not allowed to make a sound yet: then without it, rather than not at all.
      if (!loud || !film.paused) return;
      film.muted = true;
      film.play().catch(() => { /* The picture stays, with its button. */ });
    });
  }, []);

  const watch = useCallback(() => {
    // It has to exist before the click is over, or it may not make a sound.
    flushSync(() => setNear(true));
    auto.current = false;
    if (video.current) video.current.currentTime = 0;
    start(true);
  }, [start]);

  // The header would cut the picture while it runs. It may start or stop long after the page has.
  const stage = () => {
    const scene = fills.current && video.current?.paused === false ? 'full' : 'open';
    if (section.current!.dataset.scene !== scene) section.current!.dataset.scene = scene;
  };
  useEffect(stage, [phase]);

  useFollow(section, ({ top, height, view }) => {
    const shown = Math.min(top + height, view) - Math.max(top, 0);
    const share = shown / Math.min(height, view);
    if (top < view * 2 && top + height > -view) setNear(true);
    if (plays) {
      // It comes up to its full size as it reaches the middle of the screen.
      const size = 0.84 + 0.16 * ease(0, 1, clamp((view - top) / ((view + height) / 2)));
      frame.current!.style.transform = size < 1 ? `scale(${size.toFixed(4)})` : '';
    }
    if (share > 0.6) coming.current = false;
    const now = share > 0.6 || (inView.current && share > 0.25) || coming.current;
    if (now !== inView.current) {
      inView.current = now;
      calm.current?.();
      calm.current = null;
      const film = video.current;
      if (!now) {
        film?.pause();
      } else if (plays && auto.current && !isSaving()) {
        calm.current = whenCalm(() => start(false));
      }
    }
    fills.current = share > 0.6 && top < 60;
    stage();
  });
  useEffect(() => () => calm.current?.(), []);

  // A link to the film asks for all of it, and its click is what allows the sound.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest('a');
      if (link?.hash !== '#film' || link.pathname !== window.location.pathname) return;
      coming.current = inView.current = true;
      watch();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [watch]);

  // Turning a phone changes the cut, not the place in the film.
  const left = useRef({ at: 0, running: false });
  useEffect(() => {
    const film = video.current;
    if (!film) return;
    const { at, running } = left.current;
    if (at) film.currentTime = at;
    if (running) film.play().catch(() => { /* The picture stays, with its button. */ });
    return () => {
      left.current = { at: film.currentTime, running: !film.paused };
    };
  }, [cut, near]);

  const stir = () => {
    setHandled(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => setHandled(false), 2200);
  };
  useEffect(() => () => window.clearTimeout(idle.current), []);

  const toggle = () => {
    const film = video.current;
    if (!film) return;
    auto.current = false;
    if (film.paused) start(phase === 'waiting' ? true : !film.muted);
    else film.pause();
  };

  const running = phase === 'playing';
  return (
    <section
      id="film"
      ref={section}
      className="film"
      data-ground="night"
      aria-labelledby="film-title"
      aria-describedby="film-text"
    >
      <h2 id="film-title" className="sr-only">{copy.title}</h2>
      <p id="film-text" className="sr-only">{copy.description}</p>
      <div
        className="film-frame"
        ref={frame}
        data-phase={phase}
        data-quiet={(running && sound && !handled) || undefined}
        onPointerMove={stir}
        onPointerDown={stir}
        onFocus={stir}
      >
        <picture>
          <source media={copy.tall.media} srcSet={copy.tall.poster} width={copy.tall.width} height={copy.tall.height} />
          <img src={copy.wide.poster} width={copy.wide.width} height={copy.wide.height} alt={copy.posterAlt} loading="lazy" decoding="async" />
        </picture>
        {near && (
          <video
            key={cut.poster}
            ref={video}
            muted={!sound}
            loop={!sound}
            playsInline
            disablePictureInPicture
            preload={plays ? 'auto' : 'none'}
            aria-label={copy.title}
            onClick={toggle}
            onPlaying={() => setPhase('playing')}
            onPause={(event) => setPhase(event.currentTarget.ended ? 'ended' : 'paused')}
            onEnded={() => setPhase('ended')}
            onVolumeChange={(event) => setSound(!event.currentTarget.muted)}
            onTimeUpdate={({ currentTarget: film }) => {
              if (line.current && film.duration) line.current.style.transform = `scaleX(${film.currentTime / film.duration})`;
            }}
          >
            {cut.files.map((file) => <source key={file.src} src={file.src} type={file.type} />)}
          </video>
        )}
        <div className="film-controls">
          {sound && phase !== 'ended' ? (
            <button type="button" className="film-round" aria-label={copy.muteLabel} onClick={() => (video.current!.muted = true)}>
              <Icon name="sound" />
            </button>
          ) : (
            <button type="button" className="film-watch" onClick={watch}>
              <Icon name={phase === 'ended' ? 'again' : running ? 'muted' : 'play'} />
              {phase === 'ended' ? copy.againLabel : copy.playLabel}
            </button>
          )}
          {(running || phase === 'paused') && (
            <button type="button" className="film-round" aria-label={running ? copy.pauseLabel : copy.resumeLabel} onClick={toggle}>
              <Icon name={running ? 'pause' : 'play'} />
            </button>
          )}
        </div>
        <i className="film-line" ref={line} aria-hidden="true" />
      </div>
      <noscript>
        {/* Its own controls, where there are no scripts to run ours. */}
        <video className="film-plain" controls playsInline preload="none" poster={copy.wide.poster} width={copy.wide.width} height={copy.wide.height}>
          {copy.wide.files.map((file) => <source key={file.src} src={file.src} type={file.type} />)}
        </video>
      </noscript>
    </section>
  );
}
