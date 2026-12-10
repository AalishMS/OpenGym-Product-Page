import { Download, LogOut, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { config } from '../../config';
import { inkFor } from '../../components/previewTone';
import { signOut } from '../auth/session';
import { exportBackup } from '../data/backup';
import { refresh, useStore } from '../data/store';
import { setSettings, useSettings } from '../lib/settings';
import { useDark } from '../lib/theme';
import { toast } from '../ui/feedback';
import { Button, PageHeader, Segmented, Select } from '../ui/kit';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** The account, how this browser shows the training, and a copy of the data to keep. */
export function Settings() {
  const settings = useSettings();
  const dark = useDark();
  const email = useStore((state) => state.email);
  const userId = useStore((state) => state.userId);
  const data = useStore((state) => state.data);
  const [busy, setBusy] = useState(false);

  const download = () => {
    if (!userId) return;
    const { fileName, json } = exportBackup(data, userId, settings);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
    toast('Backup downloaded');
  };
  const leave = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch {
      toast('Could not sign out. Try again.', 'error');
    }
    setBusy(false);
  };

  return (
    <div className="og-page og-page--narrow">
      <PageHeader title="Settings" split={false} />

      <section className="og-card og-settings">
        <h2>Account</h2>
        <div className="og-setting">
          <div>
            <strong>{email ?? 'Signed in'}</strong>
            <p>The same account as in the app. Signing out here leaves your phone signed in.</p>
          </div>
          <Button icon={<LogOut size={16} />} onClick={() => void leave()} busy={busy}>
            Sign out
          </Button>
        </div>
        <div className="og-setting">
          <div>
            <strong>Sync</strong>
            <p>
              This page reads and writes your account directly. It checks for changes from your phone when you return to
              the tab and once a minute.
            </p>
          </div>
          <Button icon={<RefreshCw size={16} />} onClick={() => void refresh().then(() => toast('Up to date'))}>
            Check now
          </Button>
        </div>
      </section>

      <section className="og-card og-settings">
        <h2>Display</h2>
        <p className="og-settings__note">These belong to this browser. The app keeps its own on each device.</p>
        <div className="og-setting">
          <strong>Weight unit</strong>
          <Segmented
            label="Weight unit"
            value={settings.unit}
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lbs', label: 'lbs' },
            ]}
            onChange={(unit) => setSettings({ unit })}
          />
        </div>
        <div className="og-setting">
          <strong>Week starts on</strong>
          <Select
            aria-label="Week starts on"
            value={settings.weekStart}
            onChange={(event) => setSettings({ weekStart: Number(event.target.value) })}
            style={{ width: 'auto' }}
          >
            {WEEKDAYS.map((day, index) => (
              <option key={day} value={index + 1}>
                {day}
              </option>
            ))}
          </Select>
        </div>
        <div className="og-setting">
          <strong>Theme</strong>
          <Segmented
            label="Theme"
            value={settings.theme}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            onChange={(theme) => setSettings({ theme })}
          />
        </div>
        <div className="og-setting">
          <strong>Accent</strong>
          <div className="og-swatches" role="radiogroup" aria-label="Accent colour">
            {config.appAccents.map((accent) => (
              <button
                type="button"
                role="radio"
                key={accent.name}
                aria-checked={settings.accent === accent.name}
                aria-label={accent.name}
                title={accent.name}
                className={`og-swatch${settings.accent === accent.name ? ' is-selected' : ''}`}
                style={{ background: inkFor(accent.seed, dark) }}
                onClick={() => setSettings({ accent: accent.name })}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="og-card og-settings">
        <h2>Your data</h2>
        <div className="og-setting">
          <div>
            <strong>Export a backup</strong>
            <p>
              Every split, plan, block and workout in one JSON file, in the format the app imports under Settings →
              Import data.
            </p>
          </div>
          <Button icon={<Download size={16} />} onClick={download}>
            Export
          </Button>
        </div>
      </section>

      <p className="og-secondary">
        Workouts are logged in the {config.brand.name} app. This site is for planning, reviewing and correcting them at a
        desk.{' '}
        <a className="og-link" href="/">
          About {config.brand.name}
        </a>
      </p>
    </div>
  );
}
