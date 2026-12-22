// Milestones from the OpenGym git history, oldest first. Screenshots are the ones
// committed to the app repo (public/history/), fitted to a 540 × 1200 viewport.
// Long web captures trim empty space below the journal. Each pair
// highlights the UI changed at that milestone. captureCommit identifies a later
// capture when the original screenshots had not caught up with the shipped UI.
// Stats are measured at that commit: commits = `git rev-list --count`, linesOfCode =
// lines of Dart under lib/, contributors = distinct people (several aliases are one person).
// Last checked: 2026-12-22 (OpenGym@5f83205).
export interface HistoryScreen {
  src: string;
  label: string;
  alt: string;
  captureCommit?: string;
}

export interface HistoryMilestone {
  date: string;
  version: string;
  commit: string;
  title: string;
  summary: string;
  commits: number;
  contributors: number;
  linesOfCode: number;
  screens?: readonly [HistoryScreen, HistoryScreen];
}

export const historyStart = '2026-03-29';
export const historyEnd = '2026-12-22';

export const historyMilestones: HistoryMilestone[] = [
  {
    date: '2026-03-29',
    version: 'v1.0.0',
    commit: '67e95f2',
    title: 'First commit',
    summary:
      'A Flutter gym tracker built on Provider and Hive. The screenshots from that week came out blank, so day zero survives only as code.',
    commits: 1,
    contributors: 1,
    linesOfCode: 5326,
  },
  {
    date: '2026-06-11',
    version: 'v1.0.0',
    commit: 'b790a03',
    title: 'Terminal brutalism',
    summary:
      'Square cards, monospace labels and a hot-pink accent. Light and dark themes, custom accent colors and a repository layer arrive.',
    commits: 18,
    contributors: 1,
    linesOfCode: 8074,
    screens: [
      { src: '/history/2026-06-home.webp', label: 'Plan grid', alt: 'The original square workout plan grid with monospace labels' },
      { src: '/history/2026-06-settings.webp', label: 'Themes and accents', alt: 'Dark Settings with hot-pink controls and named accent colors' },
    ],
  },
  {
    date: '2026-08-24',
    version: 'v1.0.2',
    commit: '82932de',
    title: 'It becomes OpenGym',
    summary:
      'A new name and launcher icon, in-app updates from GitHub Releases, per-set targets on plans and the Lucide icon set.',
    commits: 67,
    contributors: 1,
    linesOfCode: 13916,
    screens: [
      { src: '/history/2026-08-home.webp', label: 'OpenGym branding', alt: 'The renamed OpenGym home screen and workout plans' },
      { src: '/history/2026-08-workout.webp', label: 'Workout log', alt: 'The workout log with updated icons and per-set training values' },
    ],
  },
  {
    date: '2026-09-07',
    version: 'v1.0.7',
    commit: 'df69312',
    title: 'Splits and a keypad',
    summary:
      'Split workspaces, bundled presets, a workout timer, a four-column set table with its own keypad and a redesigned Statistics screen.',
    commits: 115,
    contributors: 1,
    linesOfCode: 24053,
    screens: [
      { src: '/history/2026-09-keypad.webp', label: 'Set entry', alt: 'The custom number keypad in a set-editing sheet' },
      { src: '/history/2026-09-statistics.webp', label: 'Weekly statistics', alt: 'Weekly training volume bars and an exercise progress selector' },
    ],
  },
  {
    date: '2026-10-02',
    version: 'v1.0.9',
    commit: '065b293',
    title: 'Home, rebuilt',
    summary:
      'Home is redesigned around the next workout and the week so far, with a guided first-use tour and a larger exercise library. A second contributor joins.',
    commits: 171,
    contributors: 2,
    linesOfCode: 29076,
    screens: [
      { src: '/history/2026-10a-home.webp', label: 'Next workout', alt: 'The rebuilt Home screen with a next-workout card and weekly activity' },
      { src: '/history/2026-10a-workout.webp', label: 'Training log', alt: 'The continuous workout log with aligned set rows' },
    ],
  },
  {
    date: '2026-10-07',
    version: 'v1.0.11',
    commit: '2dbc46d',
    title: 'Faster logging',
    summary:
      'A rectangular keypad with a tall Next key, fluid swipes between plans and an activity heatmap on Statistics.',
    commits: 201,
    contributors: 2,
    linesOfCode: 30221,
    screens: [
      { src: '/history/2026-10b-keypad.webp', label: 'Faster keypad', alt: 'Rectangular keypad keys with weight adjustments and a tall Next key' },
      { src: '/history/2026-10b-statistics.webp', label: 'Exercise progress', alt: 'An estimated one-rep-max trend with exercise, measure, and period selectors' },
    ],
  },
  {
    date: '2026-10-29',
    version: 'v1.0.14',
    commit: '782dcd8',
    title: 'Training blocks',
    summary:
      'Durable training blocks with week navigation and block statistics, RPE targets on plans and the optional AI Coach.',
    commits: 296,
    contributors: 2,
    linesOfCode: 46939,
    screens: [
      { src: '/history/2026-10c-block-menu.webp', label: 'Training blocks', alt: 'The training block menu for switching, creating, renaming, and reordering blocks' },
      { src: '/history/2026-10c-block-create.webp', label: 'Create a block', alt: 'The create-block dialog with a block name and week count' },
    ],
  },
  {
    date: '2026-10-30',
    version: 'v1.0.15',
    commit: 'ca70986',
    title: 'A clearer training journal',
    summary:
      'History becomes a workout timeline with exercise cards in session details. A redesigned preset browser, a cleaner session clock and compact block statistics make planning and reviewing training easier.',
    commits: 311,
    contributors: 2,
    linesOfCode: 48074,
    screens: [
      { src: '/history/2026-10d-history.webp', label: 'Workout timeline', alt: 'Workout history arranged as dated session cards with exercise summaries' },
      { src: '/history/2026-10d-workout.webp', label: 'Session controls', alt: 'The simplified workout header with its session clock and pause control' },
    ],
  },
  {
    date: '2026-11-04',
    version: 'v1.0.16',
    commit: '5318981',
    title: 'Focused statistics',
    summary:
      'Stats splits into Overview, Strength, Blocks and Records, led by weekly weight lifted and a selectable block trend. The main tabs now swipe sideways.',
    commits: 322,
    contributors: 2,
    linesOfCode: 49081,
    screens: [
      { src: '/history/2026-11-overview.webp', label: 'Weekly overview', alt: 'Focused Stats tabs with weekly weight lifted, workout totals, and a training calendar', captureCommit: '29ec45f' },
      { src: '/history/2026-11-blocks.webp', label: 'Block trends', alt: 'The Blocks view with a selectable training trend, weekly workload, and strength gains', captureCommit: '29ec45f' },
    ],
  },
  {
    date: '2026-11-05',
    version: 'v1.0.17',
    commit: '29ec45f',
    title: 'A journal you can pick up again',
    summary:
      'History becomes a ruled journal with monthly totals and exercise summaries. Home can resume the workout in progress, the selected tab gets an accent marker, and updates download quietly in the background.',
    commits: 335,
    contributors: 2,
    linesOfCode: 51699,
    screens: [
      { src: '/history/2026-11b-history.webp', label: 'Ruled workout journal', alt: 'The redesigned History journal with monthly totals, dated rows, exercise summaries, and PR markers' },
      { src: '/history/2026-11b-home.webp', label: 'Home and navigation', alt: 'Home with a next-workout card and an accent rule marking the selected bottom tab' },
    ],
  },
  {
    date: '2026-11-06',
    version: 'v1.0.19',
    commit: 'ca88ab9',
    title: 'Feedback for every session',
    summary:
      'Live record markers and shareable workout summaries celebrate progress. Offline fonts, a full seven-day Home strip, animated statistics and a five-day full-body preset refine everyday training.',
    commits: 351,
    contributors: 2,
    linesOfCode: 52497,
    screens: [
      { src: '/history/2026-11c-home.webp', label: 'Your training week', alt: 'Home with a populated seven-day workload strip and realistic workout plans', captureCommit: 'ca88ab9' },
      { src: '/history/2026-11c-workout.webp', label: 'Set-by-set context', alt: 'Workout logging with previous weights and reps, RPE values, and the labeled Finish action', captureCommit: 'ca88ab9' },
    ],
  },
  {
    date: '2026-11-12',
    version: 'v1.0.20',
    commit: '797b177',
    title: 'Logs that stay editable',
    summary:
      'Completed workouts open for editing right in the workout screen, with date and duration corrections from its menu. The block button becomes lighter ink beside its weeks, and sample data now spans three months of training blocks.',
    commits: 359,
    contributors: 2,
    linesOfCode: 52798,
    screens: [
      { src: '/history/2026-11d-workout.webp', label: 'Lighter block button', alt: 'The workout screen with a borderless block button divided from its week tabs by a hairline' },
      { src: '/history/2026-11d-block-menu.webp', label: 'Multi-block training', alt: 'The training block menu listing Foundation, Hypertrophy, and the active Strength block' },
    ],
  },
  {
    date: '2026-11-13',
    version: 'v1.0.21',
    commit: 'c397cb7',
    title: 'Bare figures, any unit',
    summary:
      'Set rows drop their grey boxes: weights and reps sit as bare figures, RPE is colored by effort, and the keypad closes with a tick. Weights can be logged in kilograms or pounds, and bodyweight and timed lifts count toward records.',
    commits: 377,
    contributors: 2,
    linesOfCode: 54647,
    screens: [
      { src: '/history/2026-11e-keypad.webp', label: 'Bare figures', alt: 'Set rows with bare weight and rep figures, amber and orange RPE values, and the keypad editing a highlighted weight cell' },
      { src: '/history/2026-11e-settings.webp', label: 'Kilograms or pounds', alt: 'Settings with a Kilograms and Pounds weight unit choice and the Start from last week’s sets switch' },
    ],
  },
  {
    date: '2026-11-17',
    version: 'v1.0.23',
    commit: 'aaaa26c',
    title: 'Lighter surfaces',
    summary:
      'Cards that matter rise as white surfaces with soft shadows, controls become fills instead of outlines, and separators fade to hairlines. Training blocks are created and edited in one bottom sheet, now also from the plan editor.',
    commits: 395,
    contributors: 2,
    linesOfCode: 57560,
    screens: [
      { src: '/history/2026-11f-home.webp', label: 'Raised cards', alt: 'Home with the next workout and the next plan raised as white cards with soft shadows above a light grey page', captureCommit: '05f68fa' },
      { src: '/history/2026-11f-block-create.webp', label: 'Block sheet', alt: 'The Create block bottom sheet with a name field, a week stepper, and a four-week track', captureCommit: '05f68fa' },
    ],
  },
  {
    date: '2026-11-23',
    version: 'v1.0.25',
    commit: 'faf963d',
    title: 'Color-coded Home',
    summary:
      'After a motion pass that lets screens ease between states, Home marks every plan with a solid square in its own color. Each row says whether its plan is next, in progress, or done this week, and the week strip is always drawn.',
    commits: 498,
    contributors: 2,
    linesOfCode: 63513,
    screens: [
      { src: '/history/2026-11g-home.webp', label: 'Plan colors', alt: 'Home with five plans marked by solid numbered squares in pink, red, amber, olive, and green, and Leg Day tagged Next' },
      { src: '/history/2026-11g-home-dark.webp', label: 'In dark mode', alt: 'The same Home in dark mode, with brighter plan colors, an empty week strip of day letters, and a teal Start workout button' },
    ],
  },
  {
    date: '2026-11-29',
    version: 'v1.0.27',
    commit: 'd37d3cd',
    title: 'A quieter journal',
    summary:
      'History rows shrink to the workout, its block, week and duration, with records as a quiet count, and a row opens the workout where it was logged. Settings folds into a few grouped cards, where you can now pick the day your week starts on.',
    commits: 521,
    contributors: 2,
    linesOfCode: 64415,
    screens: [
      { src: '/history/2026-11h-history.webp', label: 'Workout rows', alt: 'History for November 2026 with each row showing a workout’s name, block, week, and duration, and a trophy count of personal records in the plan’s color' },
      { src: '/history/2026-11h-settings.webp', label: 'Grouped settings', alt: 'Settings grouped into Appearance, Workout, and Data cards, with theme, accent color, weight unit, and Week starts on choices' },
    ],
  },
  {
    date: '2026-12-08',
    version: 'v1.0.29',
    commit: '1e855a0',
    title: 'No account needed',
    summary:
      'OpenGym now runs without an account; signing in is optional and only adds sync. Updates install only from GitHub, checked against OpenGym’s own signing key, and the Coach runs on your own Google AI Studio key. A review of every screen leaves Stats comparing blocks with one bar each.',
    commits: 656,
    contributors: 2,
    linesOfCode: 72224,
    screens: [
      { src: '/history/2026-12-blocks.webp', label: 'One bar per block', alt: 'The Blocks view comparing Hypertrophy and Strength volume per trained week with one bar each, above the current block’s workouts, sets, volume, and records' },
      { src: '/history/2026-12-overview.webp', label: 'Headline figures', alt: 'Stats Overview with 28,043 kg lifted last week in proportional digits, the exercise filter on the right edge, weekly bars, and the training rhythm calendar' },
    ],
  },
  {
    date: '2026-12-22',
    version: 'v1.0.30',
    commit: '5f83205',
    title: 'A program for every week',
    summary:
      'Training blocks can now be programmed week by week, reviewed against the last one, and repeated heavier, with weight and rep suggestions for each exercise. The workout takes its plan’s color, swipes from plan to plan, and ticks off each set in place of its number.',
    commits: 716,
    contributors: 2,
    linesOfCode: 82825,
    screens: [
      { src: '/history/2026-12b-workout.webp', label: 'Sets ticked off', alt: 'A workout in its plan’s rose color, with two Bench Press sets ticked, the third set’s number highlighted, and a Set 3 done button' },
      { src: '/history/2026-12b-block-menu.webp', label: 'Block programs', alt: 'The training block menu open over the workout, with Program weeks, Review block, and Repeat block below the Hypertrophy and Strength blocks' },
    ],
  },
];
