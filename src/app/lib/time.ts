import { supabase } from './supabase';

/**
 * Edits are ordered on the server's clock, not this computer's. Like the
 * app's `SyncClock`, this keeps the offset measured from `sync_clock()` and
 * never hands out a stamp earlier than the last one.
 */
let offsetMs = 0;
let lastStamp = 0;

export async function measureServerClock(): Promise<void> {
  const sent = Date.now();
  const { data, error } = await supabase.rpc('sync_clock', {}, { get: true });
  const received = Date.now();
  if (error || typeof data !== 'string') return;
  const server = Date.parse(data);
  // A slow round trip says little about the offset; keep the last one.
  if (Number.isNaN(server) || received - sent > 5000) return;
  offsetMs = server - (sent + received) / 2;
}

/** Now, on the server's clock. Monotonic within this tab. */
export function serverNow(): Date {
  const now = Math.max(Date.now() + offsetMs, lastStamp + 1);
  lastStamp = now;
  return new Date(now);
}

/** A timestamp column value, as the app writes it (UTC ISO-8601). */
export const stamp = (date: Date) => date.toISOString();
export const EPOCH = '1970-01-01T00:00:00.000Z';

const pad = (value: number, width = 2) => String(value).padStart(width, '0');

/**
 * Dart's `DateTime.toIso8601String()` for a local time: wall clock, no zone.
 * A workout's `date` is stored this way inside its data, so it reads as the
 * same time of day wherever it is opened.
 */
export const localIso = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;

const ISO = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

/**
 * Parses what the app writes: ISO-8601 with up to microseconds, either zoned
 * (an instant) or zone-less (wall clock, read as local time, as Dart does).
 */
export function parseAppDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = ISO.exec(value.trim());
  if (!match) {
    const fallback = Date.parse(value);
    return Number.isNaN(fallback) ? null : new Date(fallback);
  }
  const [, year, month, day, hour, minute, second = '0', fraction = '', zone] = match;
  const ms = Math.floor(Number(`0.${fraction || '0'}`) * 1000);
  const parts = [Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), ms] as const;
  if (!zone) return new Date(...parts);
  let utc = Date.UTC(...parts);
  if (zone.toUpperCase() !== 'Z') {
    const sign = zone[0] === '-' ? -1 : 1;
    const digits = zone.slice(1).replace(':', '');
    utc -= sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4) || '0')) * 60000;
  }
  return new Date(utc);
}

/** Whether [a] is a later instant than [b], to the microsecond, as the server writes them. */
export function isLater(a: string, b: string): boolean {
  const left = parseAppDate(a)?.getTime() ?? 0;
  const right = parseAppDate(b)?.getTime() ?? 0;
  if (left !== right) return left > right;
  const fraction = (value: string) => (/[.,](\d+)/.exec(value)?.[1] ?? '').padEnd(9, '0');
  return fraction(a) > fraction(b);
}

export const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** The first day of the week holding [date]. `weekStart`: 1 Monday … 7 Sunday, as in the app. */
export function startOfWeek(date: Date, weekStart: number) {
  const day = date.getDay() === 0 ? 7 : date.getDay();
  return addDays(startOfDay(date), -((day - weekStart + 7) % 7));
}

export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Whole days from [a] to [b], by calendar date. */
export const daysBetween = (a: Date, b: Date) =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000);
