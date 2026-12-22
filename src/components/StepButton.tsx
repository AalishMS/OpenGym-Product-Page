import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

/** A plus or minus button. Holding it down repeats, faster the longer it is held. */
export function StepButton({ kind, label, disabled, onStep }: {
  kind: 'plus' | 'minus';
  label: string;
  disabled?: boolean;
  onStep: () => void;
}) {
  const timer = useRef(0);
  /** Whether the press that is going on has stepped by itself. */
  const repeated = useRef(false);
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });
  const release = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = 0;
  }, []);
  useEffect(() => release, [release]);
  // A button that runs out under the finger stops repeating.
  useEffect(() => {
    if (disabled) release();
  }, [disabled, release]);

  const press = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return;
    repeated.current = false;
    let wait = 380;
    const again = () => {
      repeated.current = true;
      latest.current();
      wait = Math.max(70, wait * 0.78);
      timer.current = window.setTimeout(again, wait);
    };
    timer.current = window.setTimeout(again, wait);
  };

  /** Letting go of a held button clicks it once more, when it has done its steps. Keys click without a press. */
  const click = (event: MouseEvent) => {
    if (!event.detail || !repeated.current) onStep();
  };

  return (
    <button
      type="button"
      className="step"
      aria-label={label}
      disabled={disabled}
      onClick={click}
      onPointerDown={press}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={kind === 'plus' ? 'M5 12h14M12 5v14' : 'M5 12h14'} /></svg>
    </button>
  );
}
