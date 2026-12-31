import { describe, expect, it } from 'vitest';
import type { RecordAchievement } from '../data/stats';
import { describePrevious, describeRecord, describeSet, formatMetric } from './describe';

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
