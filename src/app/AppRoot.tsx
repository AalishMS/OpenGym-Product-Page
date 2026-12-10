import {
  ChartColumn,
  ChevronsUpDown,
  Dumbbell,
  History as HistoryIcon,
  LayoutDashboard,
  ListChecks,
  LogOut,
  RefreshCw,
  Settings as SettingsIcon,
  UserRound,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import './app.css';
import { config } from '../config';
import { AuthScreen } from './auth/AuthScreen';
import { signOut, useAuth } from './auth/session';
import { messageOf, setActiveSplit } from './data/mutations';
import { activeSplitId, liveSplits } from './data/selectors';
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
import { WorkoutDetail } from './screens/WorkoutDetail';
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

function SplitSwitch() {
  const data = useStore((state) => state.data);
  const splits = liveSplits(data);
  const active = activeSplitId(data);
  const choose = (id: string) => {
    void setActiveSplit(id).catch((error) => toast(messageOf(error), 'error'));
  };
  return (
    <Menu
      className="og-split-switch"
      label="Switch split"
      align="start"
      trigger={
        <>
          <span className="og-split-switch__label">
            <small>Split</small>
            <strong>{splits.find((split) => split.id === active)?.name ?? 'No split'}</strong>
          </span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </>
      }
      items={[
        ...splits.map((split) => ({ label: split.name, checked: split.id === active, onSelect: () => choose(split.id) })),
        { label: 'Manage splits and blocks', divided: true, onSelect: () => void navigate('/splits') },
      ]}
    />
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
        ? ''
        : minutes < 1
          ? 'Up to date'
          : `Updated ${minutes} min ago`;
  return (
    <div className={`og-sync${error && !refreshing ? ' is-error' : ''}`} role="status">
      {refreshing ? <Spinner size={12} /> : <span className="og-sync__dot" />}
      <span>{text}</span>
    </div>
  );
}

function Account() {
  const email = useStore((state) => state.email);
  return (
    <div className="og-account">
      <span className="og-account__email" title={email ?? undefined}>
        {email ?? 'Signed in'}
      </span>
      <Menu
        label="Account"
        trigger={<UserRound size={18} />}
        items={[
          { label: 'Check for changes', icon: <RefreshCw size={16} />, onSelect: () => void refresh() },
          { label: 'Settings', icon: <SettingsIcon size={16} />, onSelect: () => void navigate('/settings') },
          {
            label: 'Sign out',
            icon: <LogOut size={16} />,
            divided: true,
            onSelect: () => void signOut().catch(() => toast('Could not sign out. Try again.', 'error')),
          },
        ]}
      />
    </div>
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
      return id ? <WorkoutDetail key={id} sessionId={id} /> : <History />;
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

function Shell() {
  const path = usePath();
  useEffect(() => startAutoRefresh(), []);
  const links = (
    <>
      {NAV.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className={`og-nav__link${isCurrent(path, to) ? ' is-current' : ''}`} aria-current={isCurrent(path, to) ? 'page' : undefined}>
          <Icon size={18} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </>
  );
  return (
    <div className="og-shell">
      <aside className="og-sidebar">
        <Link to="/" className="og-sidebar__brand">
          <Wordmark />
        </Link>
        <SplitSwitch />
        <nav className="og-nav" aria-label="Sections">
          {links}
        </nav>
        <div className="og-sidebar__foot">
          <SyncStatus />
          <Account />
        </div>
      </aside>
      <div className="og-topbar">
        <Link to="/">
          <Wordmark />
        </Link>
        <SplitSwitch />
      </div>
      <main className="og-main">
        <Screen path={path} />
      </main>
      <nav className="og-tabbar" aria-label="Sections">
        {links}
      </nav>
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
