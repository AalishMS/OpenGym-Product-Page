import { useEffect, useRef, useState } from 'react';
import { useReleaseData } from '../releaseContext';
import { useAccent } from '../accentContext';
import { follow } from '../follow';
import './Header.css';

const NAV = [
  { href: '/#film', label: 'Film' },
  { href: '/#features', label: 'Features' },
  { href: '/#personalization', label: 'Make it yours' },
  { href: '/#history', label: 'History' },
  { href: '/releases/', label: 'Releases' },
];

type Ground = 'accent' | 'paper' | 'night';
interface Under {
  ground: Ground;
  /** True while a scene fills the screen, where a bar would cut the picture. */
  away: boolean;
  /** True at the very top of the page, before any of it has moved under the header. */
  clear: boolean;
  /** True over the first section, which has a download button of its own. */
  first: boolean;
}

/** Which ground the header is over. A scene can change its answers as it plays, with data-under and data-scene. */
function useUnder(): Under {
  const [under, setUnder] = useState<Under>({ ground: 'accent', away: false, clear: true, first: true });
  useEffect(() => {
    let frame = 0;
    /** Each section with where it starts and ends, from the top of the screen. */
    const spans = new Map<HTMLElement, readonly [top: number, bottom: number]>();
    const decide = () => {
      frame = 0;
      const line = 36;
      const [[opening, [start]]] = spans;
      const clear = start > -1;
      // A scene that has the screen may begin a little below the top of it.
      const away = [...spans].some(([section, [top, bottom]]) => section.dataset.scene === 'full' && top < 60 && bottom > line);
      for (const [section, [top, bottom]] of spans) {
        if (top > line || bottom <= line) continue;
        const ground = (section.dataset.under ?? section.dataset.ground) as Ground;
        // The opening lies under the section it opens onto and comes first here, so the header goes by it until it is through.
        const next = { ground, away, clear, first: section === opening && ground === section.dataset.ground };
        setUnder((current) => (
          (Object.keys(next) as (keyof Under)[]).every((key) => current[key] === next[key]) ? current : next
        ));
        return;
      }
    };
    const look = () => {
      if (!frame) frame = requestAnimationFrame(decide);
    };
    // A scene can start or stop while the page stands still.
    const scenes = new MutationObserver(look);
    const stops = [...document.querySelectorAll<HTMLElement>('main [data-ground], footer[data-ground], footer [data-ground]')]
      .filter((section) => section.dataset.nested === undefined)
      .map((section) => {
        spans.set(section, [0, 0]);
        scenes.observe(section, { attributeFilter: ['data-scene', 'data-under'] });
        return follow(section, ({ top, height }) => {
          spans.set(section, [top, top + height]);
          look();
        });
      });
    return () => {
      cancelAnimationFrame(frame);
      scenes.disconnect();
      stops.forEach((stop) => stop());
    };
  }, []);
  return under;
}

export function Header() {
  const { config } = useReleaseData();
  const { accent, appearance } = useAccent();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const under = useUnder();

  // The phone's own browser bar takes the color of the ground at the top of the page.
  useEffect(() => {
    const dark = under.ground === 'night' || (under.ground === 'paper' && appearance === 'dark');
    const color = under.ground === 'accent' ? accent.seed : dark ? '#0d0d0d' : '#f2f2f1';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [under.ground, accent, appearance]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    // The open menu covers the page, so the page behind it should not scroll.
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    const close = () => setOpen(false);
    const desktop = window.matchMedia('(min-width: 1000px)');
    window.addEventListener('hashchange', close);
    desktop.addEventListener('change', close);
    return () => {
      window.removeEventListener('hashchange', close);
      desktop.removeEventListener('change', close);
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <header
      className={`header ${open ? 'is-open' : ''}`}
      data-ground={open ? 'accent' : under.ground}
      data-away={(under.away && !open) || undefined}
      data-clear={(under.clear && !open) || undefined}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div className="header-bar wrap">
        <a href="/" className="header-logo" onClick={close} aria-label="OpenGym home">
          <span aria-hidden="true">&gt;</span> OpenGym
        </a>

        <nav id="site-navigation" className="header-nav" aria-label="Main navigation">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className="header-link" onClick={close}>{item.label}</a>
          ))}
          <a href={config.links.repository} className="header-link" target="_blank" rel="noopener noreferrer" onClick={close}>
            GitHub
          </a>
          {/* The web app is its own page (/app/), so this is a full navigation. */}
          <a href="/app/" className="header-link" onClick={close}>Sign in</a>
          <a className="header-download" href={config.links.download} target="_blank" rel="noopener noreferrer" onClick={close}>
            Download <span>{config.hero.versionShort}</span>
          </a>
        </nav>

        {/* On a phone the one above is inside the menu. This one comes once the first screen's own has gone. */}
        <a
          className="header-get"
          href={config.links.download}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Download for Android"
          data-shown={(!under.first && !open) || undefined}
        >
          Download
        </a>

        <button
          ref={toggle}
          type="button"
          className="header-toggle"
          onClick={() => setOpen((previous) => !previous)}
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="site-navigation"
        >
          <i aria-hidden="true" />
          <i aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
