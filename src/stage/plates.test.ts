import { describe, expect, it } from 'vitest';
import { BAR_KG, LOAD_STEP, MAX_LOAD, clampLoad, formatKg, loadRatio, platesPerSide } from './plates';

/** The loads this page can show, one plate step at a time. */
const loads = Array.from({ length: (MAX_LOAD - BAR_KG) / LOAD_STEP + 1 }, (_, i) => BAR_KG + i * LOAD_STEP);

describe('plates per side', () => {
  it('loads a bar the way the app’s plate calculator does', () => {
    // The cases of the Android app's `test/plates_test.dart`.
    expect(platesPerSide(75)).toEqual([25, 2.5]);
    expect(platesPerSide(182.5)).toEqual([25, 25, 25, 5, 1.25]);
    expect(platesPerSide(76)).toEqual([25, 2.5]);
    expect(platesPerSide(20)).toEqual([]);
    expect(platesPerSide(10)).toEqual([]);
  });

  it('adds up to the load at every step', () => {
    for (const kg of loads) {
      const side = platesPerSide(kg).reduce((sum, plate) => sum + plate, 0);
      expect(BAR_KG + 2 * side, `${kg} kg`).toBe(kg);
    }
  });
});

describe('the load', () => {
  it('stays on the bar and on a plate step', () => {
    expect(clampLoad(0)).toBe(BAR_KG);
    expect(clampLoad(999)).toBe(MAX_LOAD);
    expect(clampLoad(73.4)).toBe(72.5);
  });

  it('makes type heavier with every step, from an empty bar to a full one', () => {
    const ratios = loads.map(loadRatio);
    expect(ratios[0]).toBe(0);
    expect(ratios.at(-1)).toBe(1);
    expect(ratios.every((ratio, i) => i === 0 || ratio > ratios[i - 1])).toBe(true);
  });

  it('is written as it is on a set', () => {
    expect([100, 102.5, 101.25].map(formatKg)).toEqual(['100', '102.5', '101.25']);
  });
});
