/**
 * Plate maths, kept in step with the app's own (OpenGym/lib/utils/plates.dart),
 * plus the rule this page is built on: type is as heavy as the load it names.
 */

export const BAR_KG = 20;
/** The plates a gym stocks in kilograms, heaviest first. */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export type Plate = (typeof PLATES)[number];

export const LOAD_STEP = 2.5;
export const MAX_LOAD = 260;

const hundredths = (value: number) => Math.round(value * 100);

/**
 * The plates on one side of a 20 kg bar, in the order they go on: the
 * heaviest that still fits goes first, the way a bar is loaded in practice.
 */
export function platesPerSide(kg: number): Plate[] {
  let remaining = Math.trunc((hundredths(kg) - hundredths(BAR_KG)) / 2);
  const side: Plate[] = [];
  for (const plate of PLATES) {
    while (remaining >= hundredths(plate)) {
      side.push(plate);
      remaining -= hundredths(plate);
    }
  }
  return side;
}

/** A load as it is written on a set: 100, 102.5. */
export const formatKg = (kg: number) => String(Math.round(kg * 100) / 100);

export const clampLoad = (kg: number) =>
  Math.min(MAX_LOAD, Math.max(BAR_KG, Math.round(kg / LOAD_STEP) * LOAD_STEP));

const CURVE = 85;
/** 0 for the empty bar, 1 for the heaviest load, rising fastest where most people train. */
export const loadRatio = (kg: number) => {
  const span = 1 - Math.exp(-(MAX_LOAD - BAR_KG) / CURVE);
  return Math.min(1, Math.max(0, (1 - Math.exp(-(kg - BAR_KG) / CURVE)) / span));
};

/** Archivo's axes for a load: a bare bar is a hairline, a full one is as black and wide as the face goes. */
const typeWeight = (kg: number) => 100 + 800 * loadRatio(kg);
const typeWidth = (kg: number) => 88 + 37 * loadRatio(kg);
export const typeAxes = (kg: number) =>
  `'wght' ${typeWeight(kg).toFixed(0)}, 'wdth' ${typeWidth(kg).toFixed(1)}`;

/** Which of the page's three colors each plate is painted, and what it is printed in. */
export const PLATE_COAT: Record<Plate, readonly [coat: 'ink' | 'accent' | 'paper', print: 'ink' | 'accent' | 'paper']> = {
  25: ['ink', 'paper'],
  20: ['paper', 'ink'],
  15: ['accent', 'ink'],
  10: ['ink', 'paper'],
  5: ['paper', 'ink'],
  2.5: ['accent', 'ink'],
  1.25: ['ink', 'paper'],
};

/** Each plate's size in metres: diameter and thickness step down with its weight. */
export const PLATE_SIZE: Record<Plate, { radius: number; width: number }> = {
  25: { radius: 0.225, width: 0.052 },
  20: { radius: 0.214, width: 0.046 },
  15: { radius: 0.197, width: 0.04 },
  10: { radius: 0.17, width: 0.034 },
  5: { radius: 0.13, width: 0.028 },
  2.5: { radius: 0.1, width: 0.022 },
  1.25: { radius: 0.078, width: 0.018 },
};
