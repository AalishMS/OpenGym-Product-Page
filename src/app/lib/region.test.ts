import { describe, expect, it } from 'vitest';
import { regionDefaults, regionOf } from './region';

/** The same cases as the Android app's `test/settings_provider_test.dart`. */
describe('what a region starts on', () => {
  it.each([
    ['en-US', 'lbs', 7],
    ['en-GB', 'kg', 1],
    ['fr-CA', 'kg', 7],
    ['ar-EG', 'kg', 6],
    ['en-LR', 'lbs', 1],
    ['en', 'kg', 1],
  ])('%s: %s, weekday %i', (language, unit, weekStart) => {
    expect(regionDefaults(regionOf([language]))).toEqual({ unit, weekStart });
  });

  it('is the first region the browser names', () => {
    expect(regionOf(['en', 'zh-Hant-TW', 'en-US'])).toBe('TW');
    expect(regionOf(['en-us'])).toBe('US');
    expect(regionOf(['not a tag', 'de-AT'])).toBe('AT');
    expect(regionOf(['en', 'de'])).toBeNull();
    expect(regionOf([])).toBeNull();
  });
});
