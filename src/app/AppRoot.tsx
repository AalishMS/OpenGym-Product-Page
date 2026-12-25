import {
  ChartColumn,
  Dumbbell,
  History as HistoryIcon,
  LayoutDashboard,
  ListChecks,
  LogOut,
  RefreshCw,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import '@fontsource-variable/archivo/wdth.css';
import './app.css';
import './board.css';
import { config } from '../config';
import { AuthScreen } from './auth/AuthScreen';
import { clearLinkError, signOut, useAuth } from './auth/session';
import { openAccount, refresh, startAutoRefresh, useStore } from './data/store';
import { navigate, usePath } from './lib/router';
import { useAppTheme } from './lib/theme';
import { Exercises } from './screens/Exercises';
import { History } from './screens/History';
import { LiftDetail, Stats } from './screens/Stats';
import { Overview } from './screens/Overview';
import { PlanEditor } from './screens/PlanEditor';
import { Plans } from './screens/Plans';
import { Settings } from './screens/Settings';
import { Splits } from './screens/Splits';
import { toast } from './ui/feedback';
import { Button, EmptyState, Hosts, Menu, Spinner } from './ui/kit';
import { Link } from './ui/Link';

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/plans', label: 'Plans', icon: ListChecks },
  { to: '/history', label: 'History', icon: HistoryIcon },
  { to: '/stats', label: 'Stats', icon: ChartColumn },
  { to: '/exercises', label: 'Exercises', icon: Dumbbell },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
] as const;

const isCurrent = (path: string, to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`));

function Wordmark() {
  return (
    <span className="og-wordmark" aria-label={config.brand.name}>
      <span aria-hidden="true">&gt;</span> {config.brand.name}
    </span>
  );
}

function StateScreen({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <main className="og-state">
      <Wordmark />
      <h1>{title}</h1>
      {children}
      {actions && <div className="og-state__actions">{actions}</div>}
    </main>
  );
}

function SignOutButton() {
  return (
    <Button variant="text" onClick={() => void signOut().catch(() => toast('Could not sign out. Try again.', 'error'))}>
      Sign out
    </Button>
  );
}

function SyncStatus() {
  const syncedAt = useStore((state) => state.syncedAt);
  const refreshing = useStore((state) => state.refreshing);
  const error = useStore((state) => state.error);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const minutes = syncedAt === null ? null : Math.floor(Math.max(0, now - syncedAt) / 60000);
  const text = refreshing
    ? 'Checking for changes'
    : error
      ? 'Offline. Showing the last data read.'
      : minutes === null
        ? 'Not checked yet'
        : minutes < 1
          ? 'Up to date with your phone'
          : `Checked ${minutes} min ago`;
  return (
    <button
      type="button"
      className={`og-sync${error && !refreshing ? ' is-error' : ''}`}
      title={`${text}. Check now.`}
      aria-label={`${text}. Check now.`}
      onClick={() => void refresh()}
    >
      {refreshing ? <Spinner size={14} /> : <RefreshCw size={16} aria-hidden="true" />}
      <span className="og-sync__dot" aria-hidden="true" />
    </button>
  );
}

function Account() {
  const email = useStore((state) => state.email);
  return (
    <Menu
      className="og-account"
      label={email ? `Account ${email}` : 'Account'}
      align="start"
      placement="side"
      trigger={<span className="og-account__initial">{(email ?? '?').slice(0, 1).toUpperCase()}</span>}
      items={[
        { label: email ?? 'Signed in', disabled: true, onSelect: () => undefined },
        { label: 'Settings', icon: <SettingsIcon size={16} />, divided: true, onSelect: () => void navigate('/settings') },
        {
          label: 'Sign out',
          icon: <LogOut size={16} />,
          onSelect: () => void signOut().catch(() => toast('Could not sign out. Try again.', 'error')),
        },
      ]}
    />
  );
}

function Screen({ path }: { path: string }) {
  const [, section, id] = path.split('/');
  switch (section) {
    case undefined:
    case '':
      return <Overview />;
    case 'plans':
      return id ? <PlanEditor key={id} planId={id === 'new' ? null : id} /> : <Plans />;
    case 'history':
      return <History selected={id ?? null} />;
    case 'stats':
      return id ? <LiftDetail key={id} exerciseId={decodeURIComponent(id)} /> : <Stats />;
    case 'exercises':
      return <Exercises />;
    case 'splits':
      return <Splits />;
    case 'settings':
      return <Settings />;
    default:
      return (
        <div className="og-page">
          <EmptyState
            title="This page does not exist"
            action={
              <Button variant="primary" onClick={() => void navigate('/')}>
                Go to Overview
              </Button>
            }
          />
        </div>
      );
  }
}

/** An email link that did not work, for someone who is signed in anyway. */
function LinkNotice() {
  const { linkError } = useAuth();
  if (!linkError) return null;
  return (
    <div className="og-banner og-banner--link" role="alert">
      <span>{linkError}</span>
      <Button variant="text" onClick={clearLinkError}>
        Dismiss
      </Button>
    </div>
  );
}

function Shell() {
  const path = usePath();
  useEffect(() => startAutoRefresh(), []);
  return (
    <div className="og-shell">
      <nav className="og-rail" aria-label="Sections">
        <Link to="/" className="og-rail__mark" aria-label={`${config.brand.name} overview`}>
          <span aria-hidden="true">&gt;</span>
        </Link>
        <div className="og-rail__links">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={`og-rail__link${isCurrent(path, to) ? ' is-current' : ''}`}
              aria-current={isCurrent(path, to) ? 'page' : undefined}
            >
              <span className="og-rail__icon">
                <Icon size={20} aria-hidden="true" />
              </span>
              {label}
            </Link>
          ))}
        </div>
        <div className="og-rail__foot">
          <SyncStatus />
          <Account />
        </div>
      </nav>
      <main className="og-main">
        <LinkNotice />
        <Screen path={path} />
      </main>
    </div>
  );
}

/** The signed-in web app: the same account and data as the Android app, laid out for a desk. */
export default function AppRoot() {
  useAppTheme();
  const auth = useAuth();
  const phase = useStore((state) => state.phase);
  const error = useStore((state) => state.error);
  useEffect(() => {
    document.title = `${config.brand.name} · Your training`;
  }, []);

  let content: ReactNode;
  if (auth.status === 'loading') {
    content = (
      <main className="og-state" aria-busy="true">
        <Spinner size={24} />
      </main>
    );
  } else if (auth.status === 'signed-out' || auth.recovery) {
    content = <AuthScreen />;
  } else if (phase === 'ready') {
    content = <Shell />;
  } else if (phase === 'needs-app') {
    content = (
      <StateScreen title="Open the app once first" actions={<><Button variant="primary" onClick={() => auth.userId && void openAccount(auth.userId, auth.email)}>Try again</Button><SignOutButton /></>}>
        <p>
          This account holds training from an older version of {config.brand.name}. Update the app on your phone, open
          it and let it sync. It brings the account up to date, and your training appears here.
        </p>
      </StateScreen>
    );
  } else if (phase === 'upgrade-required') {
    content = (
      <StateScreen title="This page needs an update" actions={<><Button variant="primary" onClick={() => window.location.reload()}>Reload</Button><SignOutButton /></>}>
        <p>
          Your account was updated by a newer version of {config.brand.name} than this page understands. Reload to get
          the latest version. Nothing in your account was changed.
        </p>
      </StateScreen>
    );
  } else if (phase === 'error') {
    content = (
      <StateScreen title="Could not load your training" actions={<><Button variant="primary" onClick={() => auth.userId && void openAccount(auth.userId, auth.email)}>Try again</Button><SignOutButton /></>}>
        <p>{error ?? 'Check your connection and try again.'}</p>
      </StateScreen>
    );
  } else {
    content = (
      <main className="og-state" aria-busy="true">
        <Spinner size={24} />
        <p>Loading your training</p>
      </main>
    );
  }
  return (
    <>
      {content}
      <Hosts />
    </>
  );
}
