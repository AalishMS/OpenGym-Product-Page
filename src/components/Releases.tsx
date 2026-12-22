import { useState } from 'react';
import { useReleaseData } from '../releaseContext';
import { typeAxes } from '../stage/plates';
import { DownloadIcon } from './DownloadIcon';
import './Releases.css';

const formatDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function Releases() {
  const { config, releases, synced } = useReleaseData();
  const copy = config.releasePage;
  const [query, setQuery] = useState('');
  const filtered = releases.filter((release) =>
    [release.version, release.title, ...release.changes].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  // A version is set as heavy as what it changed, on the same scale as the plates.
  const most = Math.max(...releases.map(({ changes }) => changes.length));
  const axes = (changes: number) => typeAxes(28 + 232 * (changes / most) ** 1.6);

  return (
    <>
      <section className="releases-intro" data-ground="accent" aria-labelledby="releases-title">
        <div className="wrap">
          <a className="link" href="/">{copy.backLabel}</a>
          <h1 id="releases-title" className="title">
            {copy.headline.map((line) => <span key={line}>{line}</span>)}
          </h1>
          <div className="releases-lead">
            <p className="lede">{copy.description}</p>
            <a href={config.links.download} className="btn btn-solid btn-drop" target="_blank" rel="noopener noreferrer">
              {copy.downloadLabel} {config.hero.versionShort}
              <DownloadIcon />
            </a>
          </div>
        </div>
      </section>

      <section className="releases-list" data-ground="paper" aria-label={copy.searchLabel}>
        <div className="wrap">
          <div className="releases-tools">
            <label htmlFor="release-search">{copy.searchLabel}</label>
            <input
              id="release-search"
              type="search"
              placeholder={copy.searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p>
              {synced ? copy.liveSource : `${copy.fallbackSource} ${copy.checkedAt}.`}{' '}
              <a href={`${config.links.repository}/releases`} target="_blank" rel="noopener noreferrer">{copy.githubLabel}</a>
            </p>
          </div>
          <div aria-live="polite" className="sr-only">{filtered.length} releases found</div>

          {filtered.map((release) => (
            <article className="release-entry" key={release.version} id={release.version}>
              <div className="release-mark">
                <p className="release-version figure" style={{ fontVariationSettings: axes(release.changes.length) }}>
                  {release.version.split('+')[0]}
                </p>
                <p className="release-date">
                  <time dateTime={release.date}>{formatDate(release.date)}</time>
                  {release === releases[0] && <strong>{copy.latestLabel}</strong>}
                </p>
              </div>
              <div className="release-body">
                <h2>{release.title}</h2>
                <ul>
                  {release.changes.map((change) => <li key={change}>{change}</li>)}
                </ul>
                <p className="release-links">
                  {release.apkUrl && (
                    <a className="link" href={release.apkUrl} target="_blank" rel="noopener noreferrer">{copy.downloadLabel}</a>
                  )}
                  <a className="link" href={release.url} target="_blank" rel="noopener noreferrer">{copy.releaseLabel}</a>
                  <a className="link" href={release.compare} target="_blank" rel="noopener noreferrer">{copy.changelogLabel}</a>
                </p>
              </div>
            </article>
          ))}
          {filtered.length === 0 && (
            <div className="releases-empty">
              <h2>{copy.emptyTitle}</h2>
              <p>{copy.emptyHint}</p>
              <button type="button" className="btn btn-quiet" onClick={() => setQuery('')}>{copy.clearLabel}</button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
