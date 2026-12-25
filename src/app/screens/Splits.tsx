import { ArrowDown, ArrowUp, Check, Ellipsis, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTraining } from '../data/hooks';
import {
  blockDeletionMessage,
  blockNameError,
  createBlock,
  createSplit,
  deleteBlock,
  deleteSplit,
  messageOf,
  renameSplit,
  reorderBlocks,
  setActiveSplit,
  splitNameError,
  updateBlock,
} from '../data/mutations';
import { blockLength, liveSplits, minimumBlockLength, plansOf } from '../data/selectors';
import { kBlockNameMax, kDefaultBlockWeeks, kMaxBlockWeeks, kMaxSplits, kSplitNameMax, type BlockRow, type SplitRow } from '../data/types';
import { countOf } from '../lib/format';
import { saveAsking } from '../ui/conflict';
import { confirm, toast } from '../ui/feedback';
import { Button, Dialog, Field, Menu, NumberField, PageHeader, TextInput } from '../ui/kit';
import { moveBy, useDragReorder } from '../ui/reorder';

type SplitForm = { split: SplitRow | null; name: string };
type BlockForm = { block: BlockRow | null; name: string; weeks: number };

/** Splits are separate training programmes; blocks are the phases of one, each a run of weeks. */
export function Splits() {
  const { data, splitId, split, blocks } = useTraining();
  const splits = liveSplits(data);
  const [splitForm, setSplitForm] = useState<SplitForm | null>(null);
  const [blockForm, setBlockForm] = useState<BlockForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<string[] | null>(null);
  const ordered = pending ? pending.flatMap((id) => blocks.find((block) => block.id === id) ?? []) : blocks;
  const blockIds = ordered.map((block) => block.id);

  const attempt = async (work: () => Promise<unknown>, done?: string) => {
    try {
      await work();
      if (done) toast(done);
      return true;
    } catch (error) {
      toast(messageOf(error), 'error');
      return false;
    }
  };
  const submit = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      // Null: the person was asked about another device's version, and kept editing.
      if ((await work()) === null) return;
      setSplitForm(null);
      setBlockForm(null);
      toast(done);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  };
  const reorder = async (next: string[]) => {
    setPending(next);
    await attempt(() => reorderBlocks(splitId, next));
    setPending(null);
  };
  const drag = useDragReorder(blockIds, (next) => void reorder(next));

  const removeSplit = async (target: SplitRow) => {
    const plans = plansOf(data, target.id).length;
    const workouts = Object.values(data.sessions).filter((session) => session.split_id === target.id && session.deleted_at === null).length;
    const agreed = await confirm({
      title: `Delete ${target.name}?`,
      body: (
        <>
          {plans + workouts === 0
            ? 'This deletes the split on every device. '
            : `This deletes the split with its ${countOf(plans, 'plan')} and ${countOf(workouts, 'logged workout')} on every device. `}
          <strong>It cannot be undone.</strong>
        </>
      ),
      confirm: 'Delete split',
      destructive: true,
    });
    if (agreed) await attempt(() => deleteSplit(target.id), 'Split deleted');
  };
  const removeBlock = async (block: BlockRow) => {
    const blocker = blockDeletionMessage(data, block);
    if (blocker) {
      toast(blocker, 'error');
      return;
    }
    const agreed = await confirm({ title: `Delete ${block.name}?`, body: 'The block and its weeks are removed on every device.', confirm: 'Delete', destructive: true });
    if (agreed) await attempt(() => deleteBlock(block.id), 'Block deleted');
  };

  const submitSplit = () => {
    if (!splitForm) return;
    const invalid = splitNameError(data, splitForm.name, splitForm.split?.id);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    const target = splitForm.split;
    const rename = (from: SplitRow) =>
      saveAsking(
        from,
        (over) => renameSplit(from.id, splitForm.name, over),
        (stored) => ({
          title: 'Split renamed on another device',
          body: `It is now called ${stored.name}. Saving yours replaces that name.`,
        }),
      );
    void submit(() => (target ? rename(target) : createSplit(splitForm.name)), target ? 'Split renamed' : 'Split created');
  };
  const floor = blockForm?.block ? minimumBlockLength(data, blockForm.block) : 1;
  const submitBlock = () => {
    if (!blockForm) return;
    const invalid = blockNameError(blockForm.name);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    const target = blockForm.block;
    const save = (from: BlockRow) =>
      saveAsking(
        from,
        (over) => updateBlock(from.id, blockForm.name, blockForm.weeks, from, over),
        (stored) => ({
          title: 'Block changed on another device',
          body: `It is now ${stored.name}, ${countOf(blockLength(data, stored), 'week')}. Saving yours replaces what you changed.`,
        }),
      );
    void submit(
      () => (target ? save(target) : createBlock(splitId, blockForm.name, blockForm.weeks)),
      target ? 'Block saved' : 'Block added',
    );
  };

  return (
    <div className="og-page">
      <PageHeader title="Splits and blocks" detail="A split is a training programme with its own plans and history. Blocks are its phases." />

      <div className="og-columns og-columns--even">
        <section className="og-stack" style={{ gap: 12 }}>
          <h2 className="og-section-title">
            Splits
            <Button
              size="sm"
              icon={<Plus size={16} />}
              disabled={splits.length >= kMaxSplits}
              title={splits.length >= kMaxSplits ? `You can have up to ${kMaxSplits} splits` : undefined}
              onClick={() => {
                setProblem(null);
                setSplitForm({ split: null, name: '' });
              }}
            >
              New split
            </Button>
          </h2>
          <div className="og-card og-list">
            {splits.map((entry) => {
              const active = entry.id === splitId;
              const plans = plansOf(data, entry.id).length;
              return (
                <div className="og-row" key={entry.id}>
                  <span className="og-row__main">
                    <span className="og-row__title">{entry.name}</span>
                    <span className="og-row__detail">{countOf(plans, 'plan')}</span>
                  </span>
                  {active ? (
                    <span className="og-chip og-chip--accent">
                      <Check size={14} aria-hidden="true" />
                      Active
                    </span>
                  ) : (
                    <Button size="sm" onClick={() => void attempt(() => setActiveSplit(entry.id))}>
                      Make active
                    </Button>
                  )}
                  <Menu
                    label={`Actions for ${entry.name}`}
                    trigger={<Ellipsis size={18} />}
                    items={[
                      {
                        label: 'Rename',
                        icon: <Pencil size={16} />,
                        onSelect: () => {
                          setProblem(null);
                          setSplitForm({ split: entry, name: entry.name });
                        },
                      },
                      {
                        label: 'Delete',
                        icon: <Trash2 size={16} />,
                        danger: true,
                        divided: true,
                        disabled: splits.length === 1,
                        onSelect: () => void removeSplit(entry),
                      },
                    ]}
                  />
                </div>
              );
            })}
          </div>
          <p className="og-secondary">
            The active split is the one the app and this site show. Switching it here switches it on your phone too.
          </p>
        </section>

        <section className="og-stack" style={{ gap: 12 }}>
          <h2 className="og-section-title">
            Blocks of {split?.name}
            <Button
              size="sm"
              icon={<Plus size={16} />}
              onClick={() => {
                setProblem(null);
                setBlockForm({ block: null, name: `Block ${blocks.length + 1}`, weeks: kDefaultBlockWeeks });
              }}
            >
              New block
            </Button>
          </h2>
          <div className="og-card og-list">
            {ordered.map((block, index) => {
              const length = blockLength(data, block);
              const reached = minimumBlockLength(data, block);
              return (
                <div className="og-row" key={block.id} {...drag.itemProps(block.id)}>
                  <span className="og-grip" aria-hidden="true" {...drag.handleProps(block.id)}>
                    <GripVertical size={18} />
                  </span>
                  <span className="og-row__main">
                    <span className="og-row__title">{block.name}</span>
                    <span className="og-row__detail">
                      {countOf(length, 'week')}
                      {reached > 1 || length === 1 ? `, reached week ${reached}` : ''}
                    </span>
                  </span>
                  <Menu
                    label={`Actions for ${block.name}`}
                    trigger={<Ellipsis size={18} />}
                    items={[
                      {
                        label: 'Edit',
                        icon: <Pencil size={16} />,
                        onSelect: () => {
                          setProblem(null);
                          setBlockForm({ block, name: block.name, weeks: length });
                        },
                      },
                      { label: 'Move up', icon: <ArrowUp size={16} />, disabled: index === 0, onSelect: () => void reorder(moveBy(blockIds, index, -1)) },
                      {
                        label: 'Move down',
                        icon: <ArrowDown size={16} />,
                        disabled: index === blockIds.length - 1,
                        onSelect: () => void reorder(moveBy(blockIds, index, 1)),
                      },
                      { label: 'Delete', icon: <Trash2 size={16} />, danger: true, divided: true, onSelect: () => void removeBlock(block) },
                    ]}
                  />
                </div>
              );
            })}
          </div>
          <p className="og-secondary">
            Each plan works through a block week by week as you log it. A block can be shortened down to the furthest week
            anything has reached.
          </p>
        </section>
      </div>

      <Dialog
        open={splitForm !== null}
        onClose={() => setSplitForm(null)}
        locked={busy}
        size="sm"
        title={splitForm?.split ? 'Rename split' : 'New split'}
        footer={
          <>
            <Button variant="text" onClick={() => setSplitForm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitSplit} busy={busy}>
              {splitForm?.split ? 'Rename' : 'Create'}
            </Button>
          </>
        }
      >
        <Field label="Name" error={problem} hint={splitForm?.split ? undefined : 'It starts empty, with one four-week block, and becomes the active split.'}>
          <TextInput
            autoFocus
            maxLength={kSplitNameMax}
            placeholder="Upper / Lower"
            value={splitForm?.name ?? ''}
            onChange={(event) => {
              setProblem(null);
              setSplitForm((form) => form && { ...form, name: event.target.value });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitSplit();
            }}
          />
        </Field>
      </Dialog>

      <Dialog
        open={blockForm !== null}
        onClose={() => setBlockForm(null)}
        locked={busy}
        size="sm"
        title={blockForm?.block ? 'Edit block' : 'New block'}
        footer={
          <>
            <Button variant="text" onClick={() => setBlockForm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submitBlock} busy={busy}>
              {blockForm?.block ? 'Save' : 'Add'}
            </Button>
          </>
        }
      >
        <Field label="Name" error={problem}>
          <TextInput
            autoFocus
            maxLength={kBlockNameMax}
            value={blockForm?.name ?? ''}
            onChange={(event) => {
              setProblem(null);
              setBlockForm((form) => form && { ...form, name: event.target.value });
            }}
          />
        </Field>
        <Field label="Length in weeks" hint={floor > 1 ? `At least ${floor}: week ${floor} is already in use.` : `From 1 to ${kMaxBlockWeeks} weeks.`}>
          <NumberField
            label="Length in weeks"
            value={blockForm?.weeks ?? kDefaultBlockWeeks}
            min={floor}
            max={kMaxBlockWeeks}
            onCommit={(weeks) => setBlockForm((form) => form && { ...form, weeks: weeks ?? form.weeks })}
          />
        </Field>
      </Dialog>
    </div>
  );
}
