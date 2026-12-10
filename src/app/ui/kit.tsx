import { Check, LoaderCircle, X } from 'lucide-react';
import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { answerConfirm, cx, pendingRequest, shownNotices, subscribeHost } from './feedback';
import { SplitSwitch } from './SplitSwitch';

/** The web app's controls, following the Android app's rules: fills, not outlines; one accent; sentence case. */

export function Spinner({ size = 16 }: { size?: number }) {
  return <LoaderCircle className="og-spin" size={size} aria-hidden="true" />;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` is the one filled accent action of a view; `tonal` a quieter accent; `text` has no ground. */
  variant?: 'primary' | 'secondary' | 'tonal' | 'text' | 'danger';
  size?: 'md' | 'sm';
  icon?: ReactNode;
  /** Work in flight: shows a spinner and refuses presses. */
  busy?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', icon, busy, children, className, disabled, type, ...rest }: ButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={cx('og-button', `og-button--${variant}`, size === 'sm' && 'og-button--sm', className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <Spinner /> : icon}
      {children != null && <span>{children}</span>}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: 'neutral' | 'accent' | 'danger';
}

export function IconButton({ label, tone = 'neutral', className, children, type, ...rest }: IconButtonProps) {
  return (
    <button
      type={type ?? 'button'}
      className={cx('og-icon-button', tone !== 'neutral' && `og-icon-button--${tone}`, className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('og-field', className)}>
      <span className="og-field__label">{label}</span>
      {children}
      {error ? (
        <span className="og-field__error" role="alert">
          {error}
        </span>
      ) : (
        hint && <span className="og-field__hint">{hint}</span>
      )}
    </label>
  );
}

export function TextInput({ className, invalid, ...rest }: ComponentProps<'input'> & { invalid?: boolean }) {
  return <input className={cx('og-input', invalid && 'og-input--invalid', className)} aria-invalid={invalid || undefined} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx('og-input og-select', className)} {...rest}>
      {children}
    </select>
  );
}

interface NumberFieldProps {
  value: number | null;
  onCommit: (value: number | null) => void;
  /** Shown for an empty value. */
  placeholder?: string;
  decimals?: boolean;
  negative?: boolean;
  /** Whether the field may be left empty (commits null). Otherwise an empty field restores the last value. */
  optional?: boolean;
  min?: number;
  max?: number;
  label: string;
  format?: (value: number) => string;
  className?: string;
  disabled?: boolean;
  /** Extra attributes for the input, such as a grid's keyboard handling. Its onKeyDown runs after the field's own. */
  inputProps?: Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur'>;
}

/**
 * A figure typed freely and committed on blur or Enter, so a half-typed
 * `62.` is never parsed mid-keystroke. Comma decimals are accepted.
 */
export function NumberField({
  value,
  onCommit,
  placeholder,
  decimals,
  negative,
  optional,
  min,
  max,
  label,
  format,
  className,
  disabled,
  inputProps,
}: NumberFieldProps) {
  const shown = value == null ? '' : format ? format(value) : String(value);
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const text = draft.trim().replace(',', '.');
    setDraft(null);
    if (text === '') {
      if (optional) onCommit(null);
      return;
    }
    let parsed = Number(text);
    if (!Number.isFinite(parsed)) return;
    if (!decimals) parsed = Math.round(parsed);
    if (!negative && parsed < 0) parsed = Math.abs(parsed);
    if (min != null) parsed = Math.max(min, parsed);
    if (max != null) parsed = Math.min(max, parsed);
    if (parsed !== value) onCommit(parsed);
  };
  return (
    <input
      {...inputProps}
      className={cx('og-input og-input--figure', className)}
      inputMode={decimals ? 'decimal' : 'numeric'}
      aria-label={label}
      placeholder={placeholder}
      disabled={disabled}
      value={draft ?? shown}
      onChange={(event) => {
        const pattern = decimals ? (negative ? /^-?\d*[.,]?\d*$/ : /^\d*[.,]?\d*$/) : negative ? /^-?\d*$/ : /^\d*$/;
        if (pattern.test(event.target.value)) setDraft(event.target.value);
      }}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !inputProps?.onKeyDown) (event.target as HTMLInputElement).blur();
        if (event.key === 'Escape') setDraft(null);
        inputProps?.onKeyDown?.(event);
      }}
    />
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="og-segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={cx('og-segmented__option', option.value === value && 'is-selected')}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Refuses Escape and backdrop presses, for work in flight. */
  locked?: boolean;
}

/** A modal on the native dialog element: focus is trapped and restored, Escape closes. */
export function Dialog({ open, onClose, title, children, footer, size = 'md', locked }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      className={cx('og-dialog', `og-dialog--${size}`)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) onClose();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current && !locked) onClose();
      }}
    >
      <div className="og-dialog__panel">
        <header className="og-dialog__header">
          <h2 id={titleId}>{title}</h2>
          <IconButton label="Close" onClick={onClose} disabled={locked}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="og-dialog__body">{children}</div>
        {footer && <footer className="og-dialog__footer">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Mounted once at the app's root: shows the pending confirmation and the notices. */
export function Hosts() {
  const request = useSyncExternalStore(subscribeHost, pendingRequest);
  const shown = useSyncExternalStore(subscribeHost, shownNotices);
  const answer = answerConfirm;
  return (
    <>
      <Dialog
        open={request !== null}
        onClose={() => answer(false)}
        title={request?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="text" onClick={() => answer(false)}>
              {request?.cancel ?? 'Cancel'}
            </Button>
            <Button variant={request?.destructive ? 'danger' : 'primary'} onClick={() => answer(true)} autoFocus>
              {request?.confirm}
            </Button>
          </>
        }
      >
        {request?.body && <div className="og-dialog__text">{request.body}</div>}
      </Dialog>
      <div className="og-toasts" aria-live="polite">
        {shown.map((notice) => (
          <div key={notice.id} className={cx('og-toast', notice.tone === 'error' && 'og-toast--error')} role="status">
            {notice.message}
          </div>
        ))}
      </div>
    </>
  );
}

// ─── Menus ───

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  /** A rule above this item. */
  divided?: boolean;
}

export function Menu({
  trigger,
  items,
  align = 'end',
  placement = 'down',
  label,
  className,
}: {
  /** The button's content. */
  trigger: ReactNode;
  items: readonly MenuItem[];
  align?: 'start' | 'end';
  /** Which way the list opens from its button. */
  placement?: 'down' | 'up' | 'side';
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector('button')?.focus();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    root.current?.querySelector<HTMLButtonElement>('[role="menu"] button:not(:disabled)')?.focus();
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const move = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menu"] button:not(:disabled)') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
    buttons[(next + buttons.length) % buttons.length]?.focus();
  };
  return (
    <div className={cx('og-menu', className)} ref={root}>
      <button
        type="button"
        className="og-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open && (
        <div className={cx('og-menu__list', `og-menu__list--${align}`, `og-menu__list--${placement}`)} role="menu" onKeyDown={move}>
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.divided && <hr className="og-menu__rule" />}
              <button
                type="button"
                role="menuitem"
                className={cx('og-menu__item', item.danger && 'is-danger', item.checked && 'is-checked')}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.checked && <Check size={16} aria-hidden="true" />}
              </button>
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="og-empty">
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

/** A page's heading row: title, an optional line under it, and its actions. */
/**
 * The bar at the top of a screen: its title, the split it reads (left out
 * where the split does not matter), and its actions.
 */
export function PageHeader({
  title,
  detail,
  actions,
  back,
  split = true,
}: {
  title: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
  split?: boolean;
}) {
  return (
    <header className="og-page-header">
      {back}
      <div className="og-page-header__text">
        <div className="og-page-header__title">
          <h1>{title}</h1>
          {split && <SplitSwitch />}
        </div>
        {detail && <p>{detail}</p>}
      </div>
      {actions && <div className="og-page-header__actions">{actions}</div>}
    </header>
  );
}
