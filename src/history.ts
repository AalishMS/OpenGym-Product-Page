// Milestones from the OpenGym git history, oldest first. Screenshots are the ones
// committed to the app repo (public/history/), fitted to a 540 × 1200 viewport.
// Long web captures trim empty space below the journal. Each pair
// highlights the UI changed at that milestone. captureCommit identifies a later
// capture when the original screenshots had not caught up with the shipped UI.
// linesOfCode = lines of Dart under lib/ at that commit. It is not shown: the day counter is as heavy.
// Last checked: 2026-12-31 (OpenGym@a61f373).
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
  linesOfCode: number;
  screens?: readonly [HistoryScreen, HistoryScreen];
}

export const historyStart = '2026-03-29';
export const historyEnd = '2026-12-31';

export const historyMilestones: HistoryMilestone[] = [
  {
    date: '2026-03-29',
    version: 'v1.0.0',
    commit: '67e95f2',
    title: 'First commit',
    summary:
      'The first code. The screenshots from that week came out blank.',
    linesOfCode: 5326,
  },
  {
    date: '2026-06-11',
    version: 'v1.0.0',
    commit: 'b790a03',
    title: 'Terminal brutalism',
    summary:
      'Square cards, typewriter lettering and hot pink. You can already pick a light or dark theme and your own accent color.',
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
      'A new name and icon, targets for each set in a plan, and updates from inside the app.',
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
      'Group your plans into a split, or start from a ready-made one. A workout timer, a set table with its own keypad, and a new Statistics screen.',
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
      'Home opens on your next workout and your week so far. A short tour shows new users around, and there are more exercises to pick from.',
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
      'A keypad with a tall Next key, plans you swipe between, and a calendar of the days you trained.',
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
      'Plans run in blocks you go through week by week, each with its own statistics. Plans get RPE targets, and the optional AI Coach arrives.',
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
    title: 'A timeline of workouts',
    summary:
      'History lists your workouts in order, and each one opens to show every exercise. Ready-made plans are easier to browse.',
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
    title: 'Statistics in four tabs',
    summary:
      'Overview, Strength, Blocks and Records, starting with the weight you lifted each week.',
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
    title: 'Pick up where you left off',
    summary:
      'Home can resume the workout you left open. History gets monthly totals, and updates download in the background.',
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
    title: 'Records as you lift',
    summary:
      'The app marks a record while you’re still in the workout, and you can share a summary when you’re done.',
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
    title: 'Fix a finished workout',
    summary:
      'Open a workout you’ve finished and change anything in it, down to the date and how long it took.',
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
    title: 'Kilograms or pounds',
    summary:
      'Log in either. The grey boxes around the numbers go, RPE is colored by effort, and bodyweight and timed lifts count toward records.',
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
    title: 'A lighter look',
    summary:
      'White cards, soft shadows and thinner lines. You make and edit a training block in one place.',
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
    title: 'Every plan has a color',
    summary:
      'Home marks each plan with its own color and says whether it’s next, in progress or done this week.',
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
    title: 'A shorter History',
    summary:
      'Each workout shrinks to its name, block, week and duration. Tap one to open it where you logged it. You can also pick the day your week starts on.',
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
      'The whole app works without signing in. An account only adds sync. Updates are checked against OpenGym’s own signing key before they install.',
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
      'Plan a block week by week, check it against the last one, then run it again heavier. The app suggests weight and reps for each exercise.',
    linesOfCode: 82825,
    screens: [
      { src: '/history/2026-12b-workout.webp', label: 'Sets ticked off', alt: 'A workout in its plan’s rose color, with two Bench Press sets ticked, the third set’s number highlighted, and a Set 3 done button' },
      { src: '/history/2026-12b-block-menu.webp', label: 'Block programs', alt: 'The training block menu open over the workout, with Program weeks, Review block, and Repeat block below the Hypertrophy and Strength blocks' },
    ],
  },
  {
    date: '2026-12-29',
    version: 'v1.0.34',
    commit: 'c25c13c',
    title: 'A Coach that reads your log',
    summary:
      'Ask how a lift is going, and the optional AI Coach looks it up in your training log and answers with a chart. It can also copy a program from a photo.',
    linesOfCode: 90109,
    screens: [
      { src: '/history/2026-12c-coach-answer.webp', label: 'Answers with charts', alt: 'The Coach answering “How is my squat going?”: the estimated max is 116.7 kg, up from 90.4 kg in August, above a rising Squat chart' },
      { src: '/history/2026-12c-coach-welcome.webp', label: 'Starts from your log', alt: 'The Coach’s “What should we work on?” with three findings from the log, such as Bench Press has stalled, above questions to ask' },
    ],
  },
  {
    date: '2026-12-31',
    version: 'v1.0.35',
    commit: 'a61f373',
    title: 'One rule for records',
    summary:
      'More weight, more reps, a higher estimated 1RM or a longer hold: beat any of them and the set gets a trophy, on every screen. The workout screen is simpler, with the clock at the top.',
    linesOfCode: 90785,
    screens: [
      { src: '/history/2026-12d-workout.webp', label: 'A trophy on the set', alt: 'A workout led by its clock, with the plan’s name only on its tab, and a trophy under the tick of a 77.5 kg Bench Press set that beat last week’s 75 kg' },
      { src: '/history/2026-12d-records.webp', label: 'Records by workout', alt: 'The Records list grouped under the Lower B and Upper B workouts, each lift with its set and the weight it went up from' },
    ],
  },
];
