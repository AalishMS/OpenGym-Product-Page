import type { WeightUnit } from './format';

/**
 * What a new visitor starts on where their browser is set up, by ISO 3166
 * region code: the app's `lib/utils/region_defaults.dart`. Both are only
 * starting points, and a stored choice always wins (`settings.ts`).
 */

/** Regions that weigh in pounds: the United States, its territories and Liberia. */
const POUNDS = new Set(['US', 'AS', 'GU', 'MP', 'PR', 'UM', 'VI', 'LR']);

const regions = (codes: string) => new Set(codes.split(' '));
/** Regions whose calendars start on Sunday (Unicode CLDR 48, `weekData`). */
const SUNDAY = regions(
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW',
);
/** Regions whose calendars start on Saturday, from the same table. */
const SATURDAY = regions('AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY');

/** The first region [languages] names (`en-US` is `US`), or null when none does. */
export function regionOf(languages: readonly string[]): string | null {
  for (const language of languages) {
    try {
      const { region } = new Intl.Locale(language);
      if (region) return region;
    } catch {
      // Not a language tag.
    }
  }
  return null;
}

/** The unit and first weekday of [region]; kilograms and Monday when it is unknown. */
export const regionDefaults = (region: string | null): { unit: WeightUnit; weekStart: number } => ({
  unit: region !== null && POUNDS.has(region) ? 'lbs' : 'kg',
  weekStart: region === null ? 1 : SUNDAY.has(region) ? 7 : SATURDAY.has(region) ? 6 : 1,
});
