import { useRef, useState } from 'react';
import { useMotionValueEvent, useScroll } from 'framer-motion';
import { useReleaseData } from '../releaseContext';
import { useReducedMotion } from '../useReducedMotion';
import { DownloadIcon } from './DownloadIcon';
import './Installation.css';

export function Installation() {
  const { config, releases } = useReleaseData();
  const { installation: copy, hero, links } = config;
  const reduced = useReducedMotion();
  const list = useRef<HTMLOListElement>(null);
  // Every step stands loaded until the page can follow someone down it.
  const [reached, setReached] = useState<number>(copy.steps.length);
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 88%', 'end 62%'] });

  useMotionValueEvent(scrollYProgress, 'change', (progress) => {
    list.current?.style.setProperty('--walked', String(progress));
    setReached(Math.floor(progress * copy.steps.length + 0.5));
  });

  return (
    <section id="installation" className="install" data-ground="paper" aria-labelledby="installation-title">
      <div className="install-head wrap">
        <h2 id="installation-title" className="title title--loads">
          {copy.headline.map((line) => <span key={line}>{line}</span>)}
        </h2>
        <div>
          <p className="lede">{copy.description}</p>
          <div className="install-actions">
            <a className="btn btn-solid btn-drop" href={links.download} target="_blank" rel="noopener noreferrer">
              {hero.downloadLabel}
              <DownloadIcon />
            </a>
            <a className="link" href={links.latestRelease} target="_blank" rel="noopener noreferrer">
              {copy.releaseLabel}
            </a>
          </div>
          <p className="install-version">{hero.versionLabel}, {releases[0].version}</p>
        </div>
      </div>

      <ol className="install-steps wrap" role="list" ref={list}>
        {copy.steps.map((step, i) => (
          <li key={step.title} data-reached={reduced || i < reached || undefined}>
            <span className="install-number figure" aria-hidden="true">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
