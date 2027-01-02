import { useEffect, useRef } from 'react';
import { MotionConfig, useMotionValue } from 'framer-motion';
import { Releases } from './components/Releases';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Story } from './components/Story';
import { Film } from './components/Film';
import { Demo } from './components/Demo';
import { Progress } from './components/Progress';
import { Offline } from './components/Offline';
import { Personalization } from './components/Personalization';
import { History } from './components/History';
import { Changelog } from './components/Changelog';
import { FAQ } from './components/FAQ';
import { Installation } from './components/Installation';
import { Finale } from './components/Finale';
import { Footer } from './components/Footer';
import { flood } from './flood';
import { letPass } from './hold';
import { isReleasesPath } from './seo';

/**
 * Links within the page. A place nearby is scrolled to. One further off spreads
 * out from the link instead, so that the scenes in between do not race past.
 * Back and forward stay the browser's own, and immediate.
 */
function jump(event: MouseEvent) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest('a');
  if (!link?.hash || link.pathname !== window.location.pathname || link.origin !== window.location.origin) return;
  const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
  if (!target) return;
  const { top } = target.getBoundingClientRect();
  // From the first screen to beyond the story is never near: the page would race through the dive and every chapter.
  const end = document.querySelector('.story')?.getBoundingClientRect().bottom ?? 0;
  const across = end > window.innerHeight * 1.5 && top > end - 1;
  if (!across && Math.abs(top) < window.innerHeight * 2.5) {
    const root = document.documentElement;
    letPass();
    root.style.scrollBehavior = 'smooth';
    window.setTimeout(() => (root.style.scrollBehavior = ''), 100);
    return;
  }
  event.preventDefault();
  flood(link, () => {
    // Setting the hash keeps history and the starting point for the Tab key right.
    window.location.hash = link.hash;
    target.scrollIntoView();
  });
}

function App({ path }: { path: string }) {
  const isReleases = isReleasesPath(path);
  /** The section the hero's bar opens onto. */
  const beyondRef = useRef<HTMLElement>(null);
  /** How far the hero's camera has dived into the bar, from 0 to 1. The story's first chapter arrives with it. */
  const dive = useMotionValue(0);
  useEffect(() => {
    const navigate = () => {
      // Preserve bookmarks to the old hash-based release page.
      if (window.location.hash.startsWith('#/releases')) {
        window.location.replace('/releases/');
      }
    };
    navigate();
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    if (!window.location.hash) return;
    // Back, forward and reload return people to where they were, not to where the link once took them.
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (visit?.type === 'reload' || visit?.type === 'back_forward') return;
    // The browser went there before the page knew how tall it is; go again once it does.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    document.addEventListener('click', jump);
    return () => document.removeEventListener('click', jump);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        {isReleases ? (
          <Releases />
        ) : (
          <>
            <Hero beyondRef={beyondRef} dive={dive} />
            <Story ref={beyondRef} dive={dive} />
            <Film />
            <Demo />
            <Progress />
            <Offline />
            <Personalization />
            <History />
            <Changelog />
            <Installation />
            <FAQ />
            <Finale />
          </>
        )}
      </main>
      <Footer />
    </MotionConfig>
  );
}

export default App;
