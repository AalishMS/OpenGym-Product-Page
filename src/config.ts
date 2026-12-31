/**
 * Central configuration for the OpenGym product page.
 * All copy, URLs, and asset paths are managed here for easy updates.
 */

import { releases, releasesCheckedAt } from './releases.ts';
import type { Release } from './githubReleases.ts';

const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(date));

const firstRelease = releases[releases.length - 1];

export const config = {
  brand: {
    name: 'OpenGym',
    wordmark: '> OpenGym',
  },

  links: {
    // Direct link to the latest published APK file on GitHub Releases.
    download: releases[0].apkUrl,
    // Latest GitHub release page.
    latestRelease: releases[0].url,
    repository: 'https://github.com/AalishMS/OpenGym',
  },

  releasePage: {
    checkedAt: formatDate(releasesCheckedAt, { month: 'long', day: 'numeric', year: 'numeric' }),
    apiUrl: 'https://api.github.com/repos/AalishMS/OpenGym/releases',
    headline: ['Every', 'release.'],
    description: 'Every version of OpenGym and what changed in it. The heavier the number, the more that release changed.',
    backLabel: 'Back to OpenGym',
    downloadLabel: 'Download APK',
    searchLabel: 'Search releases',
    searchPlaceholder: 'Version, feature or fix',
    latestLabel: 'Latest',
    releaseLabel: 'View release',
    changelogLabel: 'Full changelog',
    emptyTitle: 'No matching releases',
    emptyHint: 'Try a version number, or a feature such as superset.',
    clearLabel: 'Clear search',
    liveSource: 'Release details synced from GitHub. Historical highlights are summarized from releases and commits.',
    fallbackSource: 'Showing saved release details, last checked',
    githubLabel: 'View all releases on GitHub',
    notesFallback: 'See the full changelog on GitHub for the changes in this release.',
  },

  hero: {
    headline: ['Make every', 'set count.'],
    description: 'OpenGym is a free, open-source workout tracker for Android.',
    /** Left out on short phones, where the bar needs the room. */
    descriptionMore: 'Plan routines, log weight, reps, and RPE, and track personal records. No account needed, online or off.',
    accountNote: 'No account is required. Signing in is optional and adds sync across devices.',
    downloadLabel: 'Download for Android',
    exploreLabel: 'See how it works',
    versionLabel: 'Android APK',
    versionShort: releases[0].version.split('+')[0],
    /** The bar you load yourself. The headline is as heavy as what is on it. */
    load: {
      label: 'Load the bar',
      heavier: 'Add 2.5 kilograms',
      lighter: 'Take off 2.5 kilograms',
      empty: 'Just the bar',
      eachSide: 'on each side',
    },
    facts: [
      { title: 'No paywall.', text: 'No trial, no premium tier, no ads. The code is on GitHub.' },
      { title: 'No account.', text: 'Your log is on your phone, and works without signal.' },
      { title: 'No rest timer.', text: 'Nobody opens their phone 50 times in a workout.' },
    ],
  },

  /** The film, in two cuts. film/README.md says how to make them again. */
  film: {
    title: 'OpenGym in 32 seconds',
    linkLabel: 'Watch the film',
    playLabel: 'Play with sound',
    pauseLabel: 'Pause the film',
    resumeLabel: 'Carry on',
    muteLabel: 'Turn the sound off',
    againLabel: 'Watch again',
    posterAlt: 'A teal 15 kilogram plate slides onto a loaded barbell in the dark. Beside it, the total: 140.',
    /** What happens in it, for whoever cannot see it. */
    description:
      'Plates slide onto a bar and the total beside them gets heavier: 70, 110, 140 kilograms. The camera goes in through the end of the bar and comes out at the name, OpenGym. A finger starts a workout and marks three sets done, one tap each. For the fourth it adds 2.5 kilograms, and that is a new personal record: 80. One more tap logs the workout: 49 minutes, 17 sets, 112 reps. A line climbs from 135.7 to 164.3 kilograms over seven weeks. No account. No ads. No paywall. No signal? No problem. The app goes by in its eight colors, light and dark. The bar leaves the floor. Make every set count. OpenGym: free, open source, for Android. The app on screen is the real one, with sample data.',
    /** ISO 8601, for search engines. */
    duration: 'PT32S',
    published: '2026-12-28',
    wide: {
      width: 1920,
      height: 1080,
      poster: '/film/wide.webp',
      files: [
        { src: '/film/wide.mp4', type: 'video/mp4' },
        { src: '/film/wide.webm', type: 'video/webm; codecs="av01.0.09M.10, opus"' },
      ],
    },
    /** For screens held upright. */
    tall: {
      media: '(max-aspect-ratio: 3 / 4)',
      width: 1080,
      height: 1920,
      poster: '/film/tall.webp',
      files: [
        { src: '/film/tall.mp4', type: 'video/mp4' },
        { src: '/film/tall.webm', type: 'video/webm; codecs="av01.0.09M.08, opus"' },
      ],
    },
  },

  loggingDemo: {
    headline: ['Try it', 'yourself.'],
    exercise: 'Bench press',
    // Last session's sets; the demo starts from these, like the app's "Previous" column.
    previous: [
      { weight: 70, reps: 8 },
      { weight: 70, reps: 8 },
      { weight: 70, reps: 7 },
    ],
    weightStep: 2.5,
    maxReps: 30,
    hint: 'Last week you did 70 kg for 8. Do 72.5 kg for 8, or 70 kg for 9, and it’s a PR.',
    setLabel: 'Set',
    previousLabel: 'Last time',
    repsLabel: 'reps',
    completeLabel: 'Complete set',
    finishedLabel: 'Workout complete.',
    finishedNote: 'in three sets',
    resetLabel: 'Start over',
    prLabel: 'New PR',
    volumeLabel: 'Volume',
    e1rmLabel: 'Best estimated 1RM',
    note: 'Sample data. It never leaves this page.',
  },

  progressShowcase: {
    headline: ['Twelve weeks.', 'One line going up.'],
    description: 'Every lift gets a line like this one, worked out from the sets you log.',
    exercise: 'Squat',
    metric: 'estimated 1RM',
    unit: 'kg',
    weekLabel: 'Week',
    changeLabel: 'in twelve weeks',
    recordsLabel: 'personal records',
    recordLabel: 'New PR',
    note: 'Sample data',
    points: [100, 102.5, 105, 105, 107.5, 110, 110, 112.5, 115, 117.5, 117.5, 122.5],
  },
  history: {
    headline: ['Nine months', 'of changes.'],
    description: 'What the app looked like along the way.',
    // Only one hint shows: the first with a mouse or trackpad, the second on touch screens.
    hint: {
      pointer: 'Drag the bar or use the arrow keys to go back.',
      touch: 'Drag the bar or swipe the screens to go back.',
    },
    replay: 'Play from day zero',
    trackLabel: 'OpenGym version history',
    dayLabel: 'Day',
    noScreens: 'No screenshots survived from day zero.',
    previous: 'Previous version',
    next: 'Next version',
  },
  changelog: {
    title: `${releases.length} releases since ${formatDate(firstRelease.date, { month: 'long', year: 'numeric' })}.`,
    description: 'Here’s what changed lately.',
    count: 3,
    changesLabel: 'changes',
    allLabel: 'All releases',
  },

  offline: {
    /** The first line answers to the switch; the second never changes. */
    signal: { off: 'No', on: 'Weak', noun: 'signal?' },
    promise: 'Keep lifting.',
    description: 'Your plans, sets and history are on your phone. Basement gym, dead Wi‑Fi, flight mode: you log the same way.',
    switchLabel: 'Offline mode',
    offlineStatus: 'No connection.',
    onlineStatus: 'Connected.',
    savedLabel: 'saved on your phone.',
    visitorNote: 'That was your own connection. This page still works, and so would the app.',
    details: [
      { title: 'Sync if you want it', description: 'Sign in from Settings and what’s on your phone moves into your account, so a second phone has it too.' },
      { title: 'Export everything', description: 'Plans, workouts and settings, in one JSON file.' },
      { title: 'Updates from GitHub only', description: 'The app checks each download, and the key that signed it, before it installs.' },
    ],
  },

  personalization: {
    headline: ['Make it', 'yours.'],
    description: 'Pick a plate. The app takes its color, and so does this page.',
    accentLabel: 'Accent color',
    appearanceLabel: 'Appearance',
    appearances: { light: 'Light', dark: 'Dark' },
    screenLabel: 'Screen',
    screens: ['plan', 'log', 'keypad', 'progress'],
    note: 'Sample data',
    /** Beside the workout screens, which do not take the accent. */
    planNote: 'Sample data. A workout takes its color from the plan.',
  },

  installation: {
    linkLabel: 'Installation help',
    headline: ['Install it once.', 'Update with a tap.'],
    description: 'OpenGym isn’t on the Play Store, so you install an APK from GitHub. After that it downloads new versions on Wi‑Fi, and you tap Update now.',
    releaseLabel: 'View release details',
    steps: [
      {
        title: 'Download the APK',
        description: 'Tap Download for Android, on your phone.',
      },
      {
        title: 'Open the file',
        description: 'It’s in your browser’s downloads, or in Files.',
      },
      {
        title: 'Allow the install',
        description: 'Android asks before a browser or Files can install an app. Allow it, then turn it off again. Updates don’t need it.',
      },
      {
        title: 'Start training',
        description: 'Tap Continue without account, or sign in if you want sync.',
      },
    ],
  },

  /** The questions themselves are in `faq`. */
  faqSection: {
    headline: ['Questions', '& answers'],
  },

  finale: {
    headline: ['Get the app.', 'Go lift.'],
    note: 'Free, and no account needed.',
    /** What the visitor did on this page, told the way the app sums up a workout. */
    summary: {
      title: 'Your workout on this page',
      bestLabel: 'Best lift',
      barLabel: 'On your bar',
      setsLabel: 'Sets logged',
      noSets: 'Log one',
      timeLabel: 'Time',
      distanceLabel: 'Scrolled',
      recordLabel: 'New PR',
    },
  },

  footer: {
    tagline: 'Open source. Built with Flutter.',
  },

  meta: {
    siteUrl: 'https://opengymapp.vercel.app/',
    releasesTitle: 'OpenGym Releases — Android APK Downloads & Changelog',
    releasesDescription: 'Every release of OpenGym, the free workout tracker for Android: download the APK and read what changed in each version.',
    features: [
      'Free, open-source workout tracker for Android',
      'No account required; optional sign-in adds sync across devices',
      'Offline workout logging with data stored on the device',
      'Weight (kg or lb), reps, and RPE logging with a workout timer and a plate calculator',
      'Custom workout plans with supersets, training splits, and blocks, with a choice of week start day',
      'Weight and rep suggestions from the progression you pick for each exercise',
      'Block programs with a load, set count, and target RPE for each week, deloads included',
      'Workout history, personal records, and estimated one-rep max trends',
      'Local data storage with JSON export and import',
      'In-app updates installed only from GitHub Releases, with checksum and signature checks',
      'Optional AI Coach that runs on your own Google AI Studio key',
    ],
    title: 'OpenGym — Free Open-Source Gym App & Offline Workout Tracker',
    description:
      'OpenGym is a free, open-source gym app and offline workout tracker for Android. No account needed. Plan routines, log sets, track PRs, and keep your data local.',
    ogImage: '/og-image.png',
    ogImageAlt: 'OpenGym — Free open-source workout tracker for Android.',
    themeColor: '#41b9b9',
  },

  /**
   * Accent colors available in the app. Seed values taken directly from
   * `lib/providers/settings_provider.dart`. The website personalization
   * section uses these to demonstrate theme customization.
   */
  appAccents: [
    { name: 'Blue', seed: '#6AA9ED' },
    { name: 'Amber', seed: '#DB9339' },
    { name: 'Coral', seed: '#E98764' },
    { name: 'Rose', seed: '#E282A4' },
    { name: 'Teal', seed: '#41B9B9' },
    { name: 'Violet', seed: '#A399E1' },
    { name: 'Slate', seed: '#96A6BB' },
    { name: 'Green', seed: '#59BD79' },
  ] as const,

  story: {
    /** `kg` sets how heavy each title is: the work adds up, and so does the type. */
    chapters: [
      {
        id: 'plan',
        screen: 'plan',
        kg: 110,
        title: ['Plan', 'your week.'],
        description:
          'Build your own split or start from a ready-made one. In a training block each week has its own load, sets and target RPE, deload included.',
      },
      {
        id: 'log',
        screen: 'keypad',
        kg: 150,
        title: ['Whole workout,', 'one screen.'],
        description:
          'Swipe between plans, scroll through the exercises. Last time’s numbers are already in, so if you hit them again, one tap logs the set. Supersets, or swapping a lift just for today, happen right there too.',
      },
      {
        id: 'progress',
        screen: 'progress',
        kg: 200,
        title: ['See if it’s', 'working.'],
        description:
          'Weight lifted each week, every lift over time, and all your PRs. Compare a training block with the one before it, then run it again a little heavier.',
      },
    ],
  },

  faq: [
    {
      q: 'Is it really free?',
      a: 'Yes. OpenGym has no paid version, no trial and no ads. It is open source, so you can read every line of it on GitHub.',
    },
    {
      q: 'Do I need an account, or a connection?',
      a: 'No. Tap Continue without account and everything works on your phone alone, offline included. You can sign in later from Settings, and what is on your phone moves into your account.',
    },
    {
      q: 'Is it on iPhone or the Play Store?',
      a: 'No. OpenGym is an Android app that you download as an APK from GitHub Releases. After the first install, the app offers new versions itself. It installs updates only from GitHub, after checking the download and that it is signed with OpenGym’s own key.',
    },
    {
      q: 'Can it tell me what to lift next?',
      a: 'Yes, if you want it to. Pick a progression for an exercise, such as double progression, linear, total reps, or a top set with back-offs, and the workout suggests your next weight and reps, and says why. Use the suggestion or your own numbers. It works offline, without an account or the AI Coach.',
    },
    {
      q: 'What if my exercise isn’t in the list?',
      a: 'Type its name and it is added. Its history and records work like those of any built-in exercise.',
    },
    {
      q: 'How does sync work?',
      a: 'Sync is optional and needs an account. While you are signed in and online, your splits, plans, and workouts sync in the background. What you log offline syncs when you are back online, and signing out never loses workouts that have not synced yet. Update OpenGym on every phone you use: once one of them has synced with v1.0.30 or later, older versions stop syncing with that account until they are updated. App settings do not sync, but a JSON export includes them.',
    },
    {
      q: 'Can I see my training on a computer?',
      a: 'Yes, with an account. Sign in on this website with the same email and password as in the app to see your history and statistics, edit plans, splits, and training blocks, and correct a logged workout. Your phone gets the changes the next time it syncs. You still log workouts in the app, and set up supersets, progression, and block programs there; editing a plan on the website keeps them.',
    },
    {
      q: 'What is the AI Coach?',
      a: 'An optional chat about your plans, off until you turn it on in Settings. It proposes changes, and you apply only the ones you want. It runs on your own free Google AI Studio (Gemini) key, kept in your phone’s secure storage. Your plans and a training summary go straight from your phone to Google, under your key and Google’s terms.',
    },
  ],
} as const;

export function configForReleases(history: readonly Release[]) {
  const latest = history[0];
  const oldest = history.reduce((a, b) => a.date < b.date ? a : b);
  return {
    ...config,
    links: { ...config.links, download: latest.apkUrl || latest.url, latestRelease: latest.url },
    hero: {
      ...config.hero,
      versionShort: latest.version.split('+')[0],
    },
    changelog: {
      ...config.changelog,
      title: `${history.length} releases since ${formatDate(oldest.date, { month: 'long', year: 'numeric' })}.`,
    },
  };
}

/** The app's own sample data, as in its captures at OpenGym@5f83205, with a workout in progress. */
export const mockupData = {
  labels: {
    home: 'Home', history: 'History', stats: 'Stats', settings: 'Settings',
    time: '9:41', split: 'My Split', next: 'In progress', workout: 'Workout', of: 'of',
    startWorkout: 'Resume workout',
    thisWeek: 'This week', weeklySummary: '3 workouts · 48 sets',
    yourPlans: 'Your plans', manage: 'Manage', newPlan: 'New plan',
    set: 'Set', previous: 'Previous', kg: 'Kg', reps: 'Reps', rpe: 'RPE', record: 'PR',
    pause: 'Pause', finish: 'Finish', addSet: 'Add set', done: 'done', week: 'Week', block: 'Strength', nextKey: 'Next',
    statistics: 'Statistics',
  },
  activeWorkout: { status: 'Workout in progress', name: 'Upper A', elapsed: '06:20' },
  nextWorkout: {
    name: 'Upper A',
    groups: 'Chest, Back, Shoulders, Arms',
    planIndex: 0,
    /** Plans trained this week, checked on their rows. */
    trained: [1, 2, 3],
  },
  /** One entry per weekday; a trained day fills its circle, as in the app. */
  activity: [
    { day: 'M', trained: true }, { day: 'T' },
    { day: 'W', trained: true }, { day: 'T' },
    { day: 'F', trained: true }, { day: 'S', today: true }, { day: 'S' },
  ],
  /** `slot` is the plan's place among the app's ten plan colors (`planTone`). */
  plans: [
    { name: 'Upper A', summary: '5 exercises · 17 sets', slot: 0 },
    { name: 'Lower A', summary: '5 exercises · 17 sets', slot: 1 },
    { name: 'Upper B', summary: '5 exercises · 16 sets', slot: 2 },
    { name: 'Lower B', summary: '5 exercises · 15 sets', slot: 3 },
  ],
  /** Sample session with previous-set context and logged effort values. */
  workout: {
    planName: 'Upper A',
    /** Sets ticked off when the screen stands still. */
    done: 2,
    exercises: [
      {
        name: 'Bench Press',
        sets: [
          { set: 1, weight: 75, reps: 5, previous: '75 × 5', rpe: 7 },
          { set: 2, weight: 75, reps: 5, previous: '75 × 5', rpe: 7 },
          { set: 3, weight: 75, reps: 5, previous: '75 × 5', rpe: 7 },
          { set: 4, weight: 75, reps: 4, previous: '75 × 4', rpe: 9 },
        ],
      },
      {
        name: 'Barbell Row',
        sets: [
          { set: 1, weight: 70, reps: 6, previous: '70 × 6', rpe: 7 },
          { set: 2, weight: 70, reps: 6, previous: '70 × 6', rpe: 7 },
          { set: 3, weight: 70, reps: 5, previous: '70 × 5', rpe: 8 },
          { set: 4, weight: 70, reps: 6, previous: '70 × 6', rpe: 8 },
        ],
      },
    ],
  },
  workoutWeek: 3,
  visibleWeeks: [1, 2, 3],
  workoutTime: { log: '06:20', keypad: '06:20' },
  /** The keypad edits the weight of the third Bench Press set; one tap on `key` makes it a record. */
  keypad: { set: 3, field: 'Weight (kg)', value: '75', heavier: '77.5', key: '+2.5', copyTo: 'Copy to set 4', plates: 'Plates' },
  statistics: {
    tabs: ['Overview', 'Lifts', 'Blocks', 'Records'],
    weeklyTitle: 'Weekly training', weightTitle: 'Weight lifted', allExercises: 'All exercises',
    selectedLabel: 'Last week', selectedVolume: 20694, unit: 'kg',
    selectedRange: '14 – 20 Dec 2026', comparison: '+6% vs previous week',
    chartLabel: 'Swipe for earlier weeks', chartMax: '25,000 kg', axisMax: 25000,
    weeks: [
      { label: '16 Nov', volume: 16900 },
      { label: '23 Nov', volume: 18200 },
      { label: '30 Nov', volume: 11600 },
      { label: '7 Dec', volume: 19540 },
      { label: '14 Dec', volume: 20694, selected: true },
      { label: '21 Dec', volume: 19870, current: true },
    ],
    workoutStats: [
      { label: 'Workouts', value: '3' },
      { label: 'Sets', value: '50' },
      { label: 'Reps', value: '371' },
    ],
    calendarTitle: 'Training rhythm',
    /** `week` is the column a month's name stands over. */
    months: [
      { label: 'Aug', week: 2 }, { label: 'Sep', week: 7 }, { label: 'Oct', week: 11 },
      { label: 'Nov', week: 15 }, { label: 'Dec', week: 20 },
    ],
    days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    /** Days counted from the first Monday shown; the calendar ends today. */
    trainingDays: [0, 2, 4, 7, 9, 11, 12, 14, 16, 19, 21, 23, 25, 28, 30, 32, 33, 36, 38, 40, 42, 44, 46, 49, 51, 53, 56, 60, 70, 72, 74, 77, 79, 81, 82, 84, 86, 88, 92, 94, 96, 98, 100, 102, 105, 107, 109, 110, 112, 114, 116, 119, 121, 124, 126, 128, 130, 133, 136, 140, 142, 144, 147, 149, 151, 154, 156, 158],
    today: 159,
    calendarCaption: '68 training days in 23 weeks', todayLabel: 'Today',
  },
  screenLabels: { plan: 'Home', log: 'Workout', progress: 'Statistics', keypad: 'Keypad' },
} as const;
