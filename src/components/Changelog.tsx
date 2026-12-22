import { useReleaseData } from '../releaseContext';
import './Changelog.css';

const shortDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(date));

export function Changelog() {
  const { config, releases } = useReleaseData();
  const { changelog } = config;
  return (
    <section className="changelog" data-ground="night" aria-labelledby="changelog-title">
      <div className="changelog-layout wrap">
        <div>
          <h2 id="changelog-title">{changelog.title}</h2>
          <p>{changelog.description}</p>
          <a className="link" href="/releases/">{changelog.allLabel}</a>
        </div>
        <ol role="list">
          {releases.slice(0, changelog.count).map((release) => (
            <li key={release.version}>
              <a href={`/releases/#${release.version}`}>
                <span className="changelog-version figure">{release.version.split('+')[0]}</span>
                <span className="changelog-what">
                  <b>{release.title}</b>
                  <span>
                    <time dateTime={release.date}>{shortDate(release.date)}</time>, {release.changes.length} {changelog.changesLabel}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
