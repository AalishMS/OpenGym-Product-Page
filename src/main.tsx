import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import './site.css';
import { SiteRoot } from './SiteRoot';

const container = document.getElementById('root')!;

if (/^\/app(\/|$)/.test(window.location.pathname)) {
  // The signed-in app has its own page (app/index.html). A host without the
  // rewrite for its deeper paths serves this one instead; load the app anyway.
  void import('./app/AppRoot').then(({ default: AppRoot }) => {
    container.replaceChildren();
    createRoot(container).render(<AppRoot />);
  });
} else {
  const site = <SiteRoot path={window.location.pathname} />;
  if (container.querySelector('main')) hydrateRoot(container, site);
  else createRoot(container).render(site);
}
