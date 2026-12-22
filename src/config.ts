/**
 * Central configuration for the OpenGym product page.
 * All copy, URLs, and asset paths are managed here for easy updates.
 */

import { releases, releasesCheckedAt } from './releases.ts';
import type { Release } from './githubReleases.ts';

const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(date));

const firstRelease = releases[releases.length - 1];
const releaseSpanDays =
  (Date.parse(releases[0].date) - Date.parse(firstRelease.date)) / 86_400_000;

export const config = {
  brand: {
    name: 'OpenGym',
    wordmark: '> OpenGym',
    tagline: 'A training journal, brought to life.',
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
    headline: ['A little better.', 'Every release.'],
    description: 'New features, thoughtful refinements, and the fixes that keep your training moving. The heavier the number, the more that release changed.',
    backLabel: 'Back to OpenGym',
    downloadLabel: 'Download APK',
    searchLabel: 'Search releases',
    searchPlaceholder: 'Version, feature or fix',
    latestLabel: 'Latest',
    releaseLabel: 'View release',
    changelogLabel: 'Full changelog',
    emptyTitle: 'No matching releases',
    emptyHint: 'Try a version number or a feature such as timer.',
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
      { title: 'Free and open source.', text: 'Every line is on GitHub.' },
      { title: 'Works offline.', text: 'No account or signal needed.' },
      { title: 'Your data stays yours.', text: 'Stored on your phone, exportable as JSON.' },
    ],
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
    hint: 'Last week you pressed 70 kg for eight. Add a plate, complete the set, and see what the app makes of it. 72.5 kg × 8 is a new PR.',
    setLabel: 'Set',
    previousLabel: 'Last time',
    repsLabel: 'reps',
    completeLabel: 'Complete set',
    finishedLabel: 'Workout complete.',
    finishedNote: 'in three sets',
    resetLabel: 'Start over',
    prLabel: 'New PR',
    volumeLabel: 'Volume',
    e1rmLabel: 'Top estimated 1RM',
    note: 'Sample data. Nothing you log here leaves this page.',
  },

  progressShowcase: {
    headline: ['Twelve weeks.', 'One line going up.'],
    description:
      'Every set you log feeds your estimated 1RM. Pick an exercise and watch the work add up, week after week.',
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
    headline: ['Eight months', 'of iterations.'],
    description: 'From the first plan grid to today’s training journal, on the screens people used at the time.',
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
    stats: { commits: 'commits', contributors: 'contributors', linesOfCode: 'lines of code' },
  },
  changelog: {
    title: `${releases.length} releases since ${formatDate(firstRelease.date, { month: 'long', year: 'numeric' })}.`,
    description: `A new version about every ${Math.round(releaseSpanDays / (releases.length - 1))} days. Here's what changed lately.`,
    count: 3,
    changesLabel: 'changes',
    allLabel: 'All releases',
  },

  offline: {
    /** The first line answers to the switch; the second never changes. */
    signal: { off: 'No', on: 'Full', noun: 'signal.' },
    promise: 'Keep lifting.',
    description:
      'Your plans, sets, and history live on your phone, with no account to create first. Log your workout wherever you train, even when the gym’s Wi-Fi gives up.',
    accountNote: 'No account needed. Sign in only if you want sync.',
    switchLabel: 'Offline mode',
    offlineStatus: 'No connection.',
    onlineStatus: 'Connected.',
    savedLabel: 'saved on your phone.',
    visitorNote: 'That was your own connection. This page kept going, and so would your workout.',
    details: [
      { title: 'Sync when you want it', description: 'Sign in later from Settings and what’s on your phone moves into your account, ready for a second device.' },
      { title: 'Keep a copy of your own', description: 'Export your plans, sessions, and settings as a JSON backup.' },
      { title: 'Updates you can trust', description: 'The app updates itself only from GitHub Releases, checking each download and the key that signed it.' },
    ],
  },

  personalization: {
    headline: ['Make it', 'yours.'],
    description: 'Quiet neutrals, and one color you pick. Choose a plate: the app follows it, and so does this whole page.',
    accentLabel: 'Accent color',
    appearanceLabel: 'Appearance',
    appearances: { light: 'Light', dark: 'Dark' },
    screenLabel: 'Screen',
    screens: ['plan', 'log', 'keypad', 'progress'],
    note: 'Sample data',
    /** Beside the workout screens, which do not take the accent. */
    planNote: 'Sample data. A workout wears its plan’s own color.',
  },

  installation: {
    linkLabel: 'Installation help',
    headline: ['Install it once.', 'It updates itself.'],
    description: 'OpenGym for Android is an APK, straight from GitHub Releases. After the first install, the app offers new versions itself.',
    releaseLabel: 'View release details',
    steps: [
      {
        title: 'Download the APK',
        description: 'Tap Download for Android and save the APK file to your phone.',
      },
      {
        title: 'Open the downloaded file',
        description: 'Open the APK from your browser’s downloads or your Files app.',
      },
      {
        title: 'Allow installation when prompted',
        description:
          'Android may ask you to allow this browser or Files app to install apps. Allow this source for the installation, then turn the permission off again afterward.',
      },
      {
        title: 'Open it and start training',
        description:
          'Choose Continue without account to keep everything on this phone, or sign in to sync across devices. Either way, you can plan, log, and review workouts offline.',
      },
    ],
  },

  /** The questions themselves are in `faq`. */
  faqSection: {
    headline: ['Questions', '& answers'],
  },

  finale: {
    headline: ['Your next session', 'starts here.'],
    note: 'Free, open source, and yours to keep.',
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
    siteUrl: 'https://open-gym-product-page.vercel.app/',
    releasesTitle: 'OpenGym Releases — Android APK Downloads & Changelog',
    releasesDescription: 'Explore OpenGym Android app releases, download APKs, and read changes to workout logging, training plans, offline storage, and progress tracking.',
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
    headline: ['A place for all', 'the work you put in.'],
    description:
      'Three screens carry the whole routine: the plan for the week, the set you are logging right now, and the record of everything that came before.',
    /** `kg` sets how heavy each title is: the work adds up, and so does the type. */
    chapters: [
      {
        id: 'plan',
        screen: 'plan',
        kg: 50,
        title: ['Plan', 'your week.'],
        description:
          'Build your own split or pick a bundled program, then group your weeks into training blocks. Give each week its own load, set count, and target effort, deload included, and your exercises, target sets, and notes are ready for your next session.',
      },
      {
        id: 'log',
        screen: 'keypad',
        kg: 97.5,
        title: ['Stay with', 'your workout.'],
        description:
          'Previous values fill in for you, so a set that goes to plan takes one tap to tick off. Pair exercises as supersets, swap one just for today, and watch for the PR marker when a set beats your best.',
      },
      {
        id: 'progress',
        screen: 'progress',
        kg: 200,
        title: ['See the work', 'adding up.'],
        description:
          'Follow your weekly weight lifted, how often you train, and every lift over time. Review a training block against the one before it, repeat it a little heavier, and let personal records give every small improvement a place.',
      },
    ],
  },
  samplePlans: [
    { name: 'Push Day', exercises: 6, color: '#FF5722' },
    { name: 'Pull Day', exercises: 7, color: '#00A8FF' },
    { name: 'Leg Day', exercises: 7, color: '#22C55E' },
    { name: 'Upper Body', exercises: 6, color: '#8B5CF6' },
    { name: 'Full Body', exercises: 6, color: '#FF9500' },
  ],

  sampleWeekSchedule: [
    { day: 'Mon', plan: 'Push Day', done: true },
    { day: 'Tue', plan: 'Pull Day', done: true },
    { day: 'Wed', plan: 'Rest', done: true },
    { day: 'Thu', plan: 'Leg Day', done: true },
    { day: 'Fri', plan: 'Upper Body', done: false },
    { day: 'Sat', plan: 'Full Body', done: false },
    { day: 'Sun', plan: 'Rest', done: false },
  ],

  sampleProgressData: {
    exercise: 'Bench Press',
    unit: 'kg',
    personalRecord: { weight: 80, reps: 5, date: 'Aug 12' },
    chartPoints: [
      { week: 'W1', weight: 60 },
      { week: 'W2', weight: 62.5 },
      { week: 'W3', weight: 62.5 },
      { week: 'W4', weight: 65 },
      { week: 'W5', weight: 65 },
      { week: 'W6', weight: 67.5 },
      { week: 'W7', weight: 70 },
      { week: 'W8', weight: 70 },
    ],
  },

  faq: [
    {
      q: 'What is OpenGym?',
      a: 'OpenGym is a free, open-source workout tracker for Android. It lets you build workout routines and training blocks, log weight, reps, and RPE, and review workout history, personal records, and estimated one-rep max trends.',
    },
    {
      q: 'Which platforms does OpenGym support?',
      a: 'OpenGym is available for Android as an APK from the official GitHub Releases page. This website offers interactive previews of the Android app.',
    },
    {
      q: 'Do I need an account?',
      a: 'No. Choose Continue without account on the sign-in screen and OpenGym runs on your phone alone; the choice is remembered. Everything works without an account, including training splits, ready-made programs, and the AI Coach. You can sign in later from Settings, and what is on your phone moves into your account.',
    },
    {
      q: 'Does the app work without an internet connection?',
      a: 'Yes. Your workout data is stored on your phone first, so you can create plans, log workouts, and review your history without a connection. Because an account is optional, you do not need to be online for your first workout either.',
    },
    {
      q: 'How does syncing work?',
      a: 'Syncing is optional and needs an account. When you are signed in and online, OpenGym syncs your workout splits, plans, and sessions in the background. Offline changes stay on your device and sync after connectivity returns, and signing out never loses workouts that have not synced yet. Keep OpenGym updated on every phone you use: once one of them has synced with v1.0.30 or later, older versions stop syncing with that account until they are updated. App settings are not included in cloud sync; use a JSON export when you want a separate, user-controlled backup.',
    },
    {
      q: 'Can I see my training on a computer?',
      a: 'Yes, with an account. Sign in on this website with the same email and password as the app to see your overview, workout history, and statistics, edit plans, splits, and training blocks, and correct a logged workout from a full-size screen. Changes reach your phone the next time the app syncs. Workouts are still logged in the app, and supersets, progression, and block programs are set there too; editing a plan here keeps them.',
    },
    {
      q: 'Can I create my own workout plans?',
      a: 'Yes. You can build custom plans from scratch by choosing exercises from the built-in library or typing custom exercise names, and pair exercises as supersets. You can also start from bundled workout programs that install a complete weekly schedule with its rep ranges, effort, and rest.',
    },
    {
      q: 'Can OpenGym suggest weights and plan my progression?',
      a: 'Yes, if you want it to. Pick a progression for an exercise, such as double progression, linear, total reps, or a top set with back-offs, and the workout suggests your next weight and reps with the reason. You apply the suggestion or keep your own numbers. You can also program a training block week by week with a load, set count, and target RPE, deload included. It all works offline, without an account or the AI Coach.',
    },
    {
      q: 'Can I export my data?',
      a: 'Yes. OpenGym supports full data export and import through JSON files. You can back up all your plans, sessions, and settings, and restore them on another device.',
    },
    {
      q: 'What is the AI Coach?',
      a: 'The Coach is an optional assistant that is off until you turn it on in Settings. You can chat about your plans, review the changes it proposes, and apply only the ones you choose. It runs on your own free Google AI Studio (Gemini) key, kept in your phone’s secure storage, so your plans and a training summary go straight from your phone to Google under your key and Google’s terms.',
    },
    {
      q: 'How do I install the app?',
      a: 'OpenGym is distributed as an Android APK through GitHub Releases. Download the latest release, open the file, and follow the Android installation prompts. After that, the app offers new versions itself. It installs updates only from GitHub, after checking the download and that it is signed with OpenGym’s own key.',
    },
    {
      q: 'Is the app free?',
      a: 'OpenGym is an open-source project. The source code is available on GitHub and completely free to use.',
    },
  ],
} as const;

export function configForReleases(history: readonly Release[]) {
  const latest = history[0];
  const oldest = history.reduce((a, b) => a.date < b.date ? a : b);
  const newest = history.reduce((a, b) => a.date > b.date ? a : b);
  const spanDays = (Date.parse(newest.date) - Date.parse(oldest.date)) / 86_400_000;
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
      description: history.length > 1
        ? `A new version about every ${Math.max(1, Math.round(spanDays / (history.length - 1)))} days. Here's what changed lately.`
        : "Here's what changed in the latest release.",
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
    selectedRange: '14 – 20 Dec 2026', comparison: '−26% vs previous week',
    chartLabel: 'Swipe for earlier weeks', chartMax: '40,000 kg', axisMax: 40000,
    weeks: [
      { label: '16 Nov', volume: 34800 },
      { label: '23 Nov', volume: 36000 },
      { label: '30 Nov', volume: 14800 },
      { label: '7 Dec', volume: 28043 },
      { label: '14 Dec', volume: 20694, selected: true },
      { label: '21 Dec', volume: 7400, current: true },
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
    trainingDays: [113, 114, 116, 118, 120, 121, 123, 125, 127, 128, 131, 132, 134, 135, 138, 141, 142, 144, 146, 148, 149, 152, 154],
    today: 155,
    calendarCaption: '23 training days in 23 weeks', todayLabel: 'Today',
  },
  screenLabels: { plan: 'Home', log: 'Workout', progress: 'Statistics', keypad: 'Keypad' },
} as const;
