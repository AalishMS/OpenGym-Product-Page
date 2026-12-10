import { useState, type DragEvent } from 'react';

/**
 * Drag-to-reorder for a short list. A row becomes draggable only while its
 * handle is held, so text inside the row still selects and fields still
 * focus. Pair it with Move up / Move down actions for the keyboard.
 */
export function useDragReorder(ids: readonly string[], onReorder: (ids: string[]) => void) {
  const [armed, setArmed] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const reset = () => {
    setArmed(null);
    setDragging(null);
    setOver(null);
  };
  return {
    handleProps: (id: string) => ({
      onPointerDown: () => setArmed(id),
      onPointerUp: () => setArmed(null),
    }),
    itemProps: (id: string) => ({
      draggable: armed === id,
      'data-dragging': dragging === id || undefined,
      'data-over': (over === id && dragging !== id) || undefined,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', id);
        setDragging(id);
      },
      onDragOver: (event: DragEvent) => {
        if (!dragging || dragging === id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (over !== id) setOver(id);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        if (dragging && dragging !== id) onReorder(moveTo(ids, dragging, id));
        reset();
      },
      onDragEnd: reset,
    }),
  };
}

/** [ids] with [moved] put where [target] is. */
export function moveTo(ids: readonly string[], moved: string, target: string): string[] {
  const from = ids.indexOf(moved);
  const to = ids.indexOf(target);
  if (from < 0 || to < 0) return [...ids];
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** [ids] with the entry at [index] moved one place up (-1) or down (+1). */
export function moveBy(ids: readonly string[], index: number, delta: -1 | 1): string[] {
  const target = index + delta;
  if (target < 0 || target >= ids.length) return [...ids];
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
