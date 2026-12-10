import { ChevronDown } from 'lucide-react';
import { messageOf, setActiveSplit } from '../data/mutations';
import { activeSplitId, liveSplits } from '../data/selectors';
import { useStore } from '../data/store';
import { navigate } from '../lib/router';
import { toast } from './feedback';
import { Menu } from './kit';

/** The split every screen is reading, and the way to switch it. Switching here switches it on the phone too. */
export function SplitSwitch() {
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
          <span>{splits.find((split) => split.id === active)?.name ?? 'No split'}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </>
      }
      items={[
        ...splits.map((split) => ({ label: split.name, checked: split.id === active, onSelect: () => choose(split.id) })),
        { label: 'Manage splits and blocks', divided: true, onSelect: () => void navigate('/splits') },
      ]}
    />
  );
}
