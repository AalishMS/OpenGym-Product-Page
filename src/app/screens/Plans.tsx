import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Ellipsis, GripVertical, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Catalog } from '../data/catalog';
import { useTraining } from '../data/hooks';
import { deletePlan, duplicatePlan, messageOf, reorderPlans } from '../data/mutations';
import { sessionDate } from '../data/selectors';
import type { ExerciseTemplate, PlanRow } from '../data/types';
import { formatDaysAgo, formatEntryWeight, type WeightUnit } from '../lib/format';
import { navigate } from '../lib/router';
import { planColor, planVars, useDark } from '../lib/theme';
import { confirm, toast } from '../ui/feedback';
import { Button, EmptyState, Menu, PageHeader } from '../ui/kit';
import { Link } from '../ui/Link';
import { moveBy, useDragReorder } from '../ui/reorder';
import { formatHold, planPosition } from './describe';

/** The plans of the active split in their order, with what reordering, duplicating and deleting them takes. */
function usePlanActions() {
  const { splitId, plans } = useTraining();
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
  const remove = async (plan: PlanRow) => {
    const agreed = await confirm({
      title: `Delete ${plan.name}?`,
      body: 'The plan is removed from this split on every device. Workouts already logged with it stay in History.',
      confirm: 'Delete',
      destructive: true,
    });
    if (!agreed) return false;
    try {
      await deletePlan(plan.id);
      toast('Plan deleted');
      return true;
    } catch (error) {
      toast(messageOf(error), 'error');
      return false;
    }
  };
  const duplicate = async (id: string) => {
    try {
      const copy = await duplicatePlan(id);
      toast('Plan duplicated');
      void navigate(`/plans/${copy}`);
    } catch (error) {
      toast(messageOf(error), 'error');
    }
  };
  const menu = (plan: PlanRow, index: number, horizontal: boolean) => [
    { label: 'Edit', icon: <Pencil size={16} />, onSelect: () => void navigate(`/plans/${plan.id}`) },
    { label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => void duplicate(plan.id) },
    {
      label: horizontal ? 'Move left' : 'Move up',
      icon: horizontal ? <ArrowLeft size={16} /> : <ArrowUp size={16} />,
      disabled: index === 0,
      onSelect: () => void reorder(moveBy(ids, index, -1)),
    },
    {
      label: horizontal ? 'Move right' : 'Move down',
      icon: horizontal ? <ArrowRight size={16} /> : <ArrowDown size={16} />,
      disabled: index === ids.length - 1,
      onSelect: () => void reorder(moveBy(ids, index, 1)),
    },
    { label: 'Delete', icon: <Trash2 size={16} />, danger: true, divided: true, onSelect: () => void remove(plan) },
  ];
  return { ordered, ids, reorder, remove, menu };
}

/** What an exercise asks for, read at a glance: `4 × 6`, and the heaviest target. */
function targetLine(exercise: ExerciseTemplate, timed: boolean, unit: WeightUnit) {
  const sets = exercise.setTargets?.length ?? exercise.sets ?? 0;
  const targets = exercise.setTargets ?? [];
  const reps = [...new Set(targets.map((set) => set.reps))];
  const heaviest = Math.max(0, ...targets.map((set) => set.weight));
  const work = timed ? (reps.length === 1 ? formatHold(reps[0]) : 'holds') : reps.length === 1 ? String(reps[0]) : `${Math.min(...reps)}–${Math.max(...reps)}`;
  return (
    <span className="og-num">
      {sets} × {work}
      {heaviest > 0 && (
        <small>
          {formatEntryWeight(heaviest, unit)} {unit}
        </small>
      )}
    </span>
  );
}

function BoardColumn({
  plan,
  index,
  catalog,
  unit,
  last,
  menu,
  drag,
}: {
  plan: PlanRow;
  index: number;
  catalog: Catalog;
  unit: WeightUnit;
  last: Date | undefined;
  menu: ReturnType<typeof usePlanActions>['menu'];
  drag: ReturnType<typeof useDragReorder>;
}) {
  const { data } = useTraining();
  const dark = useDark();
  const exercises = plan.data.exercises ?? [];
  const sets = exercises.reduce((total, exercise) => total + (exercise.setTargets?.length ?? exercise.sets ?? 0), 0);
  const position = planPosition(data, plan.id);
  return (
    <article className="og-board__plan" style={planVars(plan.plan_color, dark)} {...drag.itemProps(plan.id)}>
      <header className="og-board__head">
        <div className="og-board__title">
          <span className="og-grip" aria-hidden="true" {...drag.handleProps(plan.id)}>
            <GripVertical size={16} />
          </span>
          <Link to={`/plans/${plan.id}`}>{plan.name}</Link>
          <Menu label={`Actions for ${plan.name}`} trigger={<Ellipsis size={18} />} items={menu(plan, index, true)} />
        </div>
        <div className="og-board__meta">
          <span>
            {exercises.length} {exercises.length === 1 ? 'exercise' : 'exercises'}, {sets} {sets === 1 ? 'set' : 'sets'}
          </span>
          {position && <span>{position.complete ? 'Block complete' : position.text}</span>}
        </div>
      </header>
      <div className="og-board__lines">
        {exercises.length === 0 && <p className="og-context__empty">No exercises yet.</p>}
        {exercises.map((exercise, at) => (
          <div className="og-board__line" key={at}>
            <span>{catalog.label(exercise.name, exercise.exerciseId)}</span>
            {targetLine(exercise, catalog.isTimed(exercise.name, exercise.exerciseId), unit)}
          </div>
        ))}
      </div>
      <footer className="og-board__foot">
        <span>{last ? `Last done ${formatDaysAgo(last).toLowerCase()}` : 'Not done yet'}</span>
        <Link className="og-link" to={`/plans/${plan.id}`}>
          Edit
        </Link>
      </footer>
    </article>
  );
}

/** Every plan of the active split side by side, in the order the app shows them. */
export function Plans() {
  const { split, catalog, unit, sessions } = useTraining();
  const { ordered, ids, reorder, menu } = usePlanActions();
  const drag = useDragReorder(ids, (next) => void reorder(next));
  const lastByPlan = new Map<string, Date>();
  for (const session of sessions) {
    if (session.plan_id && !lastByPlan.has(session.plan_id)) lastByPlan.set(session.plan_id, sessionDate(session));
  }

  return (
    <div className="og-page">
      <PageHeader
        title="Plans"
        detail={ordered.length > 1 ? 'Drag a plan by its handle to set the order the app shows them in.' : undefined}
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
      {ordered.length === 0 ? (
        <div className="og-card">
          <EmptyState
            title={`No plans in ${split?.name ?? 'this split'} yet`}
            body="A plan is one workout: its exercises and the sets you aim for. Build it here, log it on your phone."
            action={
              <Button variant="primary" onClick={() => void navigate('/plans/new')}>
                Create a plan
              </Button>
            }
          />
        </div>
      ) : (
        <div className="og-board">
          {ordered.map((plan, index) => (
            <BoardColumn
              key={plan.id}
              plan={plan}
              index={index}
              catalog={catalog}
              unit={unit}
              last={lastByPlan.get(plan.id)}
              menu={menu}
              drag={drag}
            />
          ))}
          <Link className="og-board__new" to="/plans/new">
            <Plus size={22} aria-hidden="true" />
            New plan
          </Link>
        </div>
      )}
    </div>
  );
}

/** The split's plans as a narrow list beside the editor, to jump between them. */
export function PlanList({ current }: { current: string | null }) {
  const { catalog } = useTraining();
  const dark = useDark();
  const { ordered, ids, reorder, menu } = usePlanActions();
  const drag = useDragReorder(ids, (next) => void reorder(next));
  return (
    <aside className="og-pane og-pane--scroll og-plan-list" aria-label="Plans">
      <div className="og-pane__head">
        <h2>Plans</h2>
        <Link className="og-link" to="/plans">
          See all
        </Link>
      </div>
      <div className="og-list">
        {ordered.map((plan, index) => {
          const exercises = plan.data.exercises ?? [];
          return (
            <div className={`og-row${plan.id === current ? ' is-selected' : ''}`} key={plan.id} {...drag.itemProps(plan.id)}>
              <span className="og-grip" aria-hidden="true" {...drag.handleProps(plan.id)}>
                <GripVertical size={16} />
              </span>
              <span className="og-row__marker" style={{ background: planColor(plan.plan_color, dark) }} />
              <Link className="og-row__main" to={`/plans/${plan.id}`} aria-current={plan.id === current ? 'page' : undefined}>
                <span className="og-row__title">{plan.name}</span>
                <span className="og-row__detail">
                  {exercises.length === 0 ? 'No exercises' : exercises.map((exercise) => catalog.label(exercise.name, exercise.exerciseId)).join(', ')}
                </span>
              </Link>
              <Menu label={`Actions for ${plan.name}`} trigger={<Ellipsis size={16} />} items={menu(plan, index, false)} />
            </div>
          );
        })}
        <Link className={`og-row${current === null ? ' is-selected' : ''}`} to="/plans/new">
          <Plus size={16} aria-hidden="true" />
          <span className="og-row__title">New plan</span>
        </Link>
      </div>
    </aside>
  );
}
