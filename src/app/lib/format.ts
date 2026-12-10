import { daysBetween } from './time';

/** Mirrors the app's `utils/weight_units.dart` and `utils/format.dart`. Storage is always kilograms. */
export type WeightUnit = 'kg' | 'lbs';
export const kKilogramsPerPound = 0.45359237;

export const kilogramsToUnit = (kg: number, unit: WeightUnit) => (unit === 'lbs' ? kg / kKilogramsPerPound : kg);
export const unitToKilograms = (value: number, unit: WeightUnit) => (unit === 'lbs' ? value * kKilogramsPerPound : value);

export const roundEntryWeight = (value: number) => Math.round(value * 100) / 100;
/** Pounds show to the quarter pound; kilograms to two decimals. */
export const roundShownWeight = (value: number, unit: WeightUnit) =>
  unit === 'lbs' ? Math.round(value * 4) / 4 : roundEntryWeight(value);

export const formatEntryValue = (value: number) => value.toFixed(2).replace(/\.?0+$/, '');

const formatWeight = (weight: number) => (weight === Math.round(weight) ? weight.toFixed(0) : weight.toFixed(1));

/** A weight for an input field, in the user's unit. */
export const formatEntryWeight = (kg: number, unit: WeightUnit) =>
  formatEntryValue(roundShownWeight(kilogramsToUnit(kg, unit), unit));

/** A weight for reading, in the user's unit, without the unit label. */
export const formatWeightIn = (kg: number, unit: WeightUnit) => {
  const value = kilogramsToUnit(kg, unit);
  return unit === 'lbs' ? formatEntryValue(roundShownWeight(value, unit)) : formatWeight(value);
};

export const formatWeightWithUnit = (kg: number, unit: WeightUnit) => `${formatWeightIn(kg, unit)} ${unit}`;

/** Assistance is stored as a negative weight and never shown with a minus sign. */
export const formatLoad = (kg: number, unit: WeightUnit) =>
  kg < 0 ? `${formatWeightIn(-kg, unit)} ${unit} assist` : kg === 0 ? 'Bodyweight' : formatWeightWithUnit(kg, unit);

/**
 * What a typed weight means in kilograms. A value that still shows the same
 * as the stored one keeps the stored kilograms, so opening and saving a
 * workout in pounds never drifts its weights.
 */
export function kilogramsFromEntry(entered: number, unit: WeightUnit, original?: number) {
  if (original !== undefined && roundShownWeight(kilogramsToUnit(original, unit), unit) === roundEntryWeight(entered)) {
    return original;
  }
  return unitToKilograms(entered, unit);
}

/** An estimate (a 1RM, a change in one): one decimal at most, in either unit. */
export const formatEstimate = (kg: number, unit: WeightUnit) => {
  const value = Math.round(kilogramsToUnit(kg, unit) * 10) / 10;
  return value === Math.round(value) ? value.toFixed(0) : value.toFixed(1);
};

export const formatNumber = (value: number) => Math.round(value).toLocaleString('en-US');

export function formatDuration(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mm = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return hours === 0 ? `${mm}:${ss}` : `${hours}:${mm}:${ss}`;
}

/** A length of time for reading: `1 h 12 min`, `48 min`. */
export function formatMinutes(totalSeconds: number) {
  const minutes = Math.max(0, Math.round(totalSeconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`;
}

export function formatDaysAgo(date: Date, now = new Date()) {
  const days = daysBetween(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

export const countOf = (count: number, singular: string, plural?: string) =>
  `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthName = (date: Date) => MONTHS[date.getMonth()];
export const weekdayName = (date: Date) => WEEKDAYS[date.getDay()];
/** `12 Nov` or, in another year, `12 Nov 2025`. */
export const formatDay = (date: Date, now = new Date()) =>
  `${date.getDate()} ${monthName(date)}${date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`}`;
export const formatFullDay = (date: Date) =>
  `${weekdayName(date)}, ${date.getDate()} ${monthName(date)} ${date.getFullYear()}`;
export const formatTime = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** Weekday numbers in display order. 1 is Monday and 7 Sunday, as in the app's setting. */
export const weekdaysFrom = (firstDay: number) => Array.from({ length: 7 }, (_, offset) => ((firstDay - 1 + offset) % 7) + 1);
export const weekdayLetter = (weekday: number) => 'MTWTFSS'[weekday - 1];
