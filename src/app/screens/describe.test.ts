import { describe, expect, it } from 'vitest';
import type { RecordAchievement } from '../data/stats';
import { describeOtherBests, describePrevious, describeRecord, describeSet, formatMetric } from './describe';

/** The same figures as the Android app's `test/statistics_analytics_test.dart`. */
describe('a lifted weight', () => {
  const record = (type: RecordAchievement['type']) => ({ type, value: 43.75, previousValue: 41.25 }) as RecordAchievement;

  it('reads as it was logged', () => {
    expect(describeSet({ weight: 43.75, reps: 8 }, 'kg', false)).toBe('43.75 kg × 8');
    expect(describeSet({ weight: 43.75, reps: 8 }, 'lbs', false)).toBe('96.5 lbs × 8');
    expect(describeSet({ weight: -11.25, reps: 8 }, 'kg', false)).toBe('11.25 kg assist × 8');
    expect(describeSet({ weight: 11.25, reps: 45 }, 'kg', true)).toBe('11.25 kg for 45 s');
    expect(describeSet({ weight: 60, reps: 8 }, 'kg', false)).toBe('60 kg × 8');
    for (const type of ['heaviestWeight', 'repBest'] as const) {
      expect(describeRecord(record(type), 'kg')).toBe('43.75 kg');
      expect(describePrevious(record(type), 'kg')).toBe('41.25 kg');
    }
    expect(formatMetric(43.75, 'bestWeight', 'none', 'kg')).toBe('43.75 kg');
    // A change of one small plate.
    expect(formatMetric(1.25, 'bestWeight', 'none', 'kg')).toBe('1.25 kg');
    expect(formatMetric(11.25, 'bestWeight', 'assistance', 'kg')).toBe('11.25 kg assist');
  });

  it('is not an estimate, which keeps one decimal', () => {
    expect(describeRecord(record('estimatedOneRepMax'), 'kg')).toBe('43.8 kg');
    expect(describePrevious(record('estimatedOneRepMax'), 'kg')).toBe('41.3 kg');
    expect(formatMetric(43.75, 'estimatedOneRepMax', 'none', 'kg')).toBe('43.8 kg');
  });
});

describe('the other bests of a record', () => {
  it('read as one line, each with its own figure', () => {
    const best = (type: RecordAchievement['type'], value: number, reps: number | null = null) => ({ type, value, reps }) as RecordAchievement;
    expect(describeOtherBests([best('estimatedOneRepMax', 99.17), best('repBest', 85, 5)], 'kg')).toBe('Also estimated 1RM 99.2 kg, 5-rep best 85 kg');
    expect(describeOtherBests([best('repBest', -10, 8)], 'kg')).toBe('Also 8-rep best 10 kg assist');
  });
});
