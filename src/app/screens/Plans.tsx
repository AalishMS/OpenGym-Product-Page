import { ArrowDown, ArrowUp, Copy, Ellipsis, GripVertical, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTraining } from '../data/hooks';
import { deletePlan, duplicatePlan, messageOf, reorderPlans } from '../data/mutations';
import { countOf } from '../lib/format';
import { navigate } from '../lib/router';
import { planColor, useDark } from '../lib/theme';
import { confirm, toast } from '../ui/feedback';
import { Button, EmptyState, Menu, PageHeader } from '../ui/kit';
import { Link } from '../ui/Link';
import { moveBy, useDragReorder } from '../ui/reorder';
import { exerciseLine, planPosition } from './describe';

/** The active split's plans, in the order the app shows them. */
export function Plans() {
  const { data, split, splitId, plans, catalog } = useTraining();
  const dark = useDark();
  // The order as dragged, shown until the server has every new position.
  const [pending, setPending] = useState<string[] | null>(null);
  const ordered = pending ? pending.flatMap((id) => plans.find((plan) => plan.id === id) ?? []) : plans;
  const ids = ordered.map((plan) => plan.id);

  const reorder = async (next: string[]) => {
    setPending(next);
    try {
      await reorderPlans(splitId, next);
    } catch (error) {
      toast(messageOf(error), 'error');
    } finally {
      setPending(null);
    }
  };
  const drag = useDragReorder(ids, (next) => void reorder(next));

  const remove = async (id: string, name: string) => {
    const agreed = await confirm({
      title: `Delete ${name}?`,
      body: 'The plan is removed from this split on every device. Workouts already logged with it stay in History.',
      confirm: 'Delete',
      destructive: true,
    });
    if (!agreed) return;
    try {
      await deletePlan(id);
      toast('Plan deleted');
    } catch (error) {
      toast(messageOf(error), 'error');
    }
  };
  const duplicate = async (id: string) => {
    try {
      const copy = await duplicatePlan(id);
      void navigate(`/plans/${copy}`);
    } catch (error) {
      toast(messageOf(error), 'error');
    }
  };

  return (
    <div className="og-page">
      <PageHeader
        title="Plans"
        detail={split ? `${split.name} · drag to set the order the app shows them in` : undefined}
        actions={
          <>
            <Button icon={<Layers size={18} />} onClick={() => void navigate('/splits')}>
              Splits and blocks
            </Button>
            <Button variant="primary" icon={<Plus size={18} />} onClick={() => void navigate('/plans/new')}>
              New plan
            </Button>
          </>
        }
      />
      <div className="og-card og-list">
        {ordered.length === 0 && (
          <EmptyState
            title="No plans in this split"
            body="A plan is one workout: its exercises and the sets you aim for. Build it here, log it on your phone."
            action={
              <Button variant="primary" onClick={() => void navigate('/plans/new')}>
                Create a plan
              </Button>
            }
          />
        )}
        {ordered.map((plan, index) => {
          const position = planPosition(data, plan.id);
          const exercises = plan.data.exercises ?? [];
          const sets = exercises.reduce((total, exercise) => total + (exercise.setTargets?.length ?? exercise.sets ?? 0), 0);
          return (
            <div className="og-row og-row--plan" key={plan.id} {...drag.itemProps(plan.id)}>
              <span className="og-grip" aria-hidden="true" {...drag.handleProps(plan.id)}>
                <GripVertical size={18} />
              </span>
              <span className="og-row__marker" style={{ background: planColor(plan.plan_color, dark) }} />
              <Link className="og-row__main" to={`/plans/${plan.id}`}>
                <span className="og-row__title">{plan.name}</span>
                <span className="og-row__detail">{exerciseLine(catalog, exercises, 5) || 'No exercises'}</span>
              </Link>
              <span className="og-row__figures og-hide-narrow">
                <span>
                  <strong>{exercises.length}</strong> {exercises.length === 1 ? 'exercise' : 'exercises'}
                </span>
                <span>
                  <strong>{sets}</strong> {sets === 1 ? 'set' : 'sets'}
                </span>
              </span>
              {position && (
                <span className={`og-chip og-hide-narrow${position.complete ? ' og-chip--accent' : ''}`}>
                  {position.complete ? 'Block complete' : position.text}
                </span>
              )}
              <Menu
                label={`Actions for ${plan.name}`}
                trigger={<Ellipsis size={18} />}
                items={[
                  { label: 'Edit', icon: <Pencil size={16} />, onSelect: () => void navigate(`/plans/${plan.id}`) },
                  { label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => void duplicate(plan.id) },
                  { label: 'Move up', icon: <ArrowUp size={16} />, disabled: index === 0, onSelect: () => void reorder(moveBy(ids, index, -1)) },
                  {
                    label: 'Move down',
                    icon: <ArrowDown size={16} />,
                    disabled: index === ids.length - 1,
                    onSelect: () => void reorder(moveBy(ids, index, 1)),
                  },
                  { label: 'Delete', icon: <Trash2 size={16} />, danger: true, divided: true, onSelect: () => void remove(plan.id, plan.name) },
                ]}
              />
            </div>
          );
        })}
      </div>
      {ordered.length > 0 && (
        <p className="og-secondary">
          {countOf(ordered.length, 'plan')}. Changes reach your phone the next time the app syncs: when it opens, or within a
          few seconds if it is already open.
        </p>
      )}
    </div>
  );
}
