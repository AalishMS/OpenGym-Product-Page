import { useReleaseData } from '../releaseContext';
import './Footer.css';

export function Footer() {
  const { config } = useReleaseData();
  return (
    <footer className="footer" data-ground="night">
      <div className="footer-row wrap">
        <a href="/" className="footer-logo"><span aria-hidden="true">&gt;</span> OpenGym</a>
        <nav aria-label="Footer">
          <a className="link" href="/#film">Film</a>
          <a className="link" href="/#features">Features</a>
          <a className="link" href="/#history">History</a>
          <a className="link" href="/releases/">Releases</a>
          <a className="link" href={config.links.repository} target="_blank" rel="noopener noreferrer">GitHub</a>
        </nav>
        <p>{config.footer.tagline}</p>
      </div>
    </footer>
  );
}
