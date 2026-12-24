import { useRef, useState } from 'react';
import { clamp, useFollow } from '../follow';
import { useReleaseData } from '../releaseContext';
import { useReducedMotion } from '../useReducedMotion';
import { DownloadIcon } from './DownloadIcon';
import { Title } from './Title';
import './Installation.css';

export function Installation() {
  const { config, releases } = useReleaseData();
  const { installation: copy, hero, links } = config;
  const reduced = useReducedMotion();
  const list = useRef<HTMLOListElement>(null);
  // Every step stands loaded until the page can follow someone down it.
  const [reached, setReached] = useState<number>(copy.steps.length);
  const walked = useRef<HTMLElement>(null);
  useFollow(list, ({ top, height, view }) => {
    const progress = clamp((0.88 * view - top) / (height + 0.26 * view));
    walked.current!.style.transform = reduced ? '' : `scaleX(${progress.toFixed(4)})`;
    setReached(Math.floor(progress * copy.steps.length + 0.5));
  });

  return (
    <section id="installation" className="install" data-ground="paper" aria-labelledby="installation-title">
      <div className="install-head wrap">
        <Title id="installation-title" lines={copy.headline} />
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
        <i className="install-walked" ref={walked} aria-hidden="true" />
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
