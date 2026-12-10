import type { ReactNode } from 'react';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/** Confirmations and notices, callable from anywhere. `Hosts` in the kit shows them. */

export interface ConfirmRequest {
  title: string;
  body?: ReactNode;
  confirm: string;
  cancel?: string;
  destructive?: boolean;
  resolve: (value: boolean) => void;
}

export interface Notice {
  id: number;
  message: string;
  tone: 'neutral' | 'error';
}

let pendingConfirm: ConfirmRequest | null = null;
let notices: Notice[] = [];
export const pendingRequest = () => pendingConfirm;
export const shownNotices = () => notices;
let nextNotice = 1;
const hostListeners = new Set<() => void>();
const emitHost = () => {
  for (const listener of hostListeners) listener();
};
export const subscribeHost = (listener: () => void) => {
  hostListeners.add(listener);
  return () => hostListeners.delete(listener);
};

/** Asks before something that cannot be undone, or that discards work. */
export function confirm(request: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    pendingConfirm?.resolve(false);
    pendingConfirm = { ...request, resolve };
    emitHost();
  });
}

export function toast(message: string, tone: Notice['tone'] = 'neutral') {
  const id = nextNotice++;
  notices = [...notices.slice(-2), { id, message, tone }];
  emitHost();
  window.setTimeout(
    () => {
      notices = notices.filter((notice) => notice.id !== id);
      emitHost();
    },
    tone === 'error' ? 7000 : 3500,
  );
}

export function answerConfirm(value: boolean) {
  pendingConfirm?.resolve(value);
  pendingConfirm = null;
  emitHost();
}
