# OpenGym Product Page

The landing page and product showcase for [OpenGym](https://github.com/AalishMS/OpenGym), an offline-first workout tracking application for Android.

Built with React 19, TypeScript, and Vite.

## Screenshots

| Routine & Plans | Active Workout | Custom Keypad | Analytics |
| :---: | :---: | :---: | :---: |
| <img src="./public/screenshots/home.png" width="200" alt="Routine Screen" /> | <img src="./public/screenshots/workout.png" width="200" alt="Active Workout" /> | <img src="./public/screenshots/workout_keypad.png" width="200" alt="Keypad Input" /> | <img src="./public/screenshots/statistics.png" width="200" alt="Analytics" /> |

| Workout journal | Training blocks | Lifts | Records |
| :---: | :---: | :---: | :---: |
| <img src="./public/screenshots/history.png" width="200" alt="Workout journal listing each workout with its block, week, duration, and record count" /> | <img src="./public/screenshots/statistics_2.png" width="200" alt="Training blocks compared with one bar each" /> | <img src="./public/screenshots/statistics_3.png" width="200" alt="Estimated one-rep max trend for a lift" /> | <img src="./public/screenshots/statistics_records.png" width="200" alt="Records" /> |

The gallery shows **v1.0.35+36** (OpenGym commit `a61f373`, December 31, 2026),
with the app's own sample data. It is copied from the app's README, whose
`refresh-screenshots` skill says how to take it again.

The app previews on the page were last checked against **v1.0.30+31** (OpenGym
commit `5f83205`, December 22, 2026). They use the same sample data: a quieter
Home with a row of day circles, and a workout that ticks off sets in place of
their numbers. In them a workout wears its plan's color, so the Workout and
Keypad previews do not follow the accent picked on the page. A record's trophy
and the name *volume* follow OpenGym `c91cb2d`, which is newer. The page copy
covers block programs, supersets, and progression suggestions from v1.0.30, and
still follows v1.0.28 on accounts: OpenGym works without signing in, updates
install only from GitHub after a checksum and signature check, and the Coach
runs on the user's own Google AI Studio key.

The History timeline uses two captures of the UI changed at each milestone,
with individual captions and alt text configured in `src/history.ts`. Historical
images come from the milestone's app commit unless `captureCommit` records a
later capture of that UI. They are fitted to a 540 × 1200 phone viewport without
stretching; long web captures trim empty space below the journal.

## Features

- **A bar you can load:** the hero holds a live 3D barbell. Add or take off plates and they drop into place, the bar bends, and the headline gets heavier with the load. The first scroll sends the camera round the bar and into its end cap, in two seconds; at the bottom of the page the same bar is lifted, with a summary of the visit hanging from it.
- **One phone, three screens:** a phone built in depth turns from planning to logging to progress, and comes apart in layers while each chapter is read. Each chapter is two clicks of a mouse wheel or about one swipe, and its text slides into place by itself. You first see it through the end of the bar.
- **A film:** thirty-two seconds of the app and the bar, in one cut for wide screens and one for phones. It starts without a sound for whoever stops at it, and with sound from the link in the hero. It is made of code too: `film/` holds everything it is rendered from.
- **Set logging demo:** log three sets the way the app does, plate by plate, with last time's numbers, live volume and estimated 1RM, and a stamp for a new record, judged by the app's own rules (`src/records.ts`).
- **Progress chart:** twelve weeks of a lift, drawn as you scroll, readable by pointer, touch and keyboard.
- **Offline switch:** cut the signal and the sets keep saving. It also reacts when the visitor really goes offline.
- **Theme switcher:** the app's 8 accents as plates, plus light and dark. A choice floods the whole page, using the same tone solver as the app, and is remembered.
- **History timeline:** nine months of the app's own screens, as a stack to play, drag, swipe or step through.
- **Release history:** every version with search, each number as heavy as the release changed.
- **FAQ:** price, accounts, installation, weight suggestions, sync, and the AI Coach.

## How the page works

The design has one rule: **type weighs what it carries.** `src/stage/plates.ts`
turns kilograms into plates and into the weight and width axes of the display
face, and the figures and headlines that name a load are set from it. Two
sections have scales of their own: the progress chart, whose weeks lie only a
few plates apart, and the timeline, whose day count is as heavy as the code
behind it.

- **The bar** (`src/stage/`) is a small WebGL 2 renderer written for this page, with no 3D library: `barbell.ts` holds the scene and its physics, `mesh.ts` the geometry, `shaders.ts` the materials, and `shots.ts` every camera position. `BarStage.tsx` puts it on the page, carries that one bar from the opening to the ending, lowers its resolution on slow machines and stops it off screen.
- **The colors** are three grounds: `data-ground="accent"`, `"paper"` or `"night"` on a section sets its background, text and controls. The tokens are in `src/site.css`. `src/index.css` is only the base it shares with the web app.
- **The phones** are two things turning as one. The screen is HTML (`AppMockup.tsx`), so it stays sharp in 3D, follows the chosen accent, and its parts can rise off the glass. The body behind it, with its steel band, buttons, cameras and glass, is drawn by a second small WebGL renderer (`phone.ts`, `phoneMesh.ts`, `phoneShaders.ts`), which loads once the opening has settled and serves every phone on the page. `Device.tsx` gives both the same angles. Until the body is there, or where it cannot be, a plain black one in CSS stands in.
- **Scrolling** is read in one place, `src/follow.ts`, which tells a section how far it has come only while it is near the screen. At the top of the page, scrolling only chooses a state, and a timer plays the move to it, so nothing can be left halfway. The page scrolls by itself, with one exception: while such a move plays, `src/hold.ts` keeps it in place, at the middle of the chapter it turns to, and puts it back when a swipe that was already under way moves it. That only happens while everything on the screen is pinned, so nothing is seen to move. Home, End and links within the page pass.
  - **The dive:** the hero is either at the top or through. Leaving the top plays the camera's whole way into the cap of the bar, and coming back plays it in reverse. The story lies over the hero from the top of the page, and `Hero.tsx` cuts it to the shape of that cap until it fills the screen, so it is seen through the end of the bar. A page that is loaded further down, or jumps past the story, finds it open.
  - **The chapters:** on a wide screen the phone and its three texts are pinned for 3.25 steps, and the page chooses which chapter they show. A step is `--step` in `src/site.css`: half a screen, or two clicks of a wheel that moves in clicks. `src/wheel.ts` tells such a wheel from a trackpad. It only changes the step at the top of the page, because that changes how tall the page is, and keeps it for the visit so that a reload returns to the same chapter. On smaller screens the first chapter stands still for 1.25 steps, so it is at the top of the screen when the dive opens, and the rest scroll by with a phone each.
- **The film** (`Film.tsx`) is only fetched as someone comes near it, starts once they have stopped, and pauses when they leave. Its picture stands in until then, and stays, with a play button, for reduced motion and data saving. Browsers get AV1 or H.264 from `public/film/`; `film/README.md` says how to make those files again.
- **Without motion, scripts or WebGL** the page is complete. The server renders every section in its finished state, and a section only winds itself back to animate after hydration, and only if the visitor has not asked for reduced motion. Where the bar cannot be drawn, pictures of it from `public/stage/` stand in.

Those pictures and `public/og-image.png` are taken from the renderer itself.
After changing the bar or its opening and closing shots, take them again:

```bash
node scripts/render-stills.mjs   # then open the address it prints
```

## Web app

`/app/` is a second way into an OpenGym account, made for a desk: sign in with
the same email and password as the Android app (or create an account) and see
the overview, plans, history, statistics, exercises, splits and blocks the
phone has.

- **What it does:** overview of the week, plan editor (exercises, set targets,
  colour, order), splits and training blocks, workout history with editing and
  deleting of logged workouts, statistics and per-lift progress, custom
  exercises with rename and merge, and a backup export in the app's JSON
  format. Workouts are still logged in the app; ready-made programs, backup
  import and the AI Coach are in the app only.
- **How it stores data:** it has no cache of its own. It reads and writes the
  account's rows in the app's Supabase project directly, under the same
  row-level security, with the app's conflict rules (the newest edit wins, a
  delete is a tombstone), so the phone picks changes up on its next sync.
  Plans and workouts hold settings this client does not show (supersets,
  progression, rep ranges, and whatever a newer app adds), and the server
  replaces their exercise lists whole, so an edit copies each exercise and set
  with everything in it (`planDraft.ts`).
  A set added to a logged workout has no weight until one is typed, if the
  exercise is lifted with weight. That is only so in the draft: the app cannot
  read a stored weight that is null, so Save asks for it (`sessionDraft.ts`).
  An editor's save names the version it was opened from (`updateOpened` in
  `mutations.ts`). When another device changed or deleted that plan, workout,
  exercise, split or block since, nothing is saved until the person chooses
  between keeping on editing and saving theirs over it.
  Deleting a plan with a workout begun in it asks first: only the phone can
  finish one, so the choice here is to discard it or cancel (`deletePlan.ts`).
  A request ends after 30 seconds without an answer (`patientFetch.ts`), and a
  save over the server's size limits says which one; what was typed stays.
  Display settings (unit, week start, theme, accent) stay in the browser. A new
  account starts on the unit and first weekday of the browser's region
  (`region.ts`). Anyone who may have used the site before keeps kilograms and
  Monday (`settleSettings` in `settings.ts`).
- **Where it lives:** `app/index.html` is its own entry (`src/app/main.tsx`),
  not indexed by search engines and not prerendered. `vercel.json` sends every
  `/app/*` path to it; the dev and preview servers do the same.
- **Auth emails:** confirmation and password-reset links return to
  `<site>/app/`. That URL has to be on the Supabase project's list of allowed
  redirect URLs (Authentication → URL Configuration), or the links fall back
  to the project's Site URL.
  A link brings back a code, not a session (PKCE): it works once, within
  5 minutes of the request, and only in the browser that asked, although the
  email says an hour. `src/app/auth/session.ts` reads it, cleans the address
  bar and says so when a link fails; the texts are in `src/app/auth/link.ts`.

### Working on it

```bash
scripts/local-supabase.sh start ../OpenGym   # local Supabase from the app's migrations, writes .env.local
npm run dev                                   # http://localhost:5173/app/
npm test                                      # unit tests, plus the account tests against the local stack
scripts/local-supabase.sh stop                # removes .env.local again
```

Without `.env.local` the dev server talks to the real project, and the account
tests (`src/app/data/account.test.ts`) are skipped: they create accounts, so
they only ever run against `127.0.0.1`. The rules the web app shares with the
phone (IDs, the exercise library and its search, the starting week of a plan,
block lengths, sets left for next time, sets with no weight yet, when a workout
counts as begun, load types, the order of lifts, records and estimated 1RM) are
ports of the app's Dart code; when one changes in the app, change it in
`src/app/data/` too, and in `src/records.ts` or `src/stage/plates.ts` if the
product page shows it. How weights read and what a region starts on are in
`src/app/lib/`. Names in `exerciseSearchNames.ts` only find an exercise: never
add one to the aliases in `library.ts`, which decide which exercise a name is. A test keeps the page's 1RM estimate equal to the web app's.

## Tech Stack

- **Framework:** React 19
- **Language:** TypeScript
- **Build Tool:** Vite 8
- **Animation:** Framer Motion
- **Linter:** Oxlint
- **Styles:** Plain CSS with CSS custom properties
- **3D:** WebGL 2, without a library
- **Fonts:** Manrope (the app's typeface) for text, and Archivo's weight and width axes for headlines and figures

## Project Structure

```
OpenGym_Product_Page/
├── app/                  # entry of the web app
├── film/                 # what the film is made from; not part of the build
├── public/
│   ├── film/             # the film, as the page plays it
│   ├── fonts/
│   ├── history/          # captures for the History timeline
│   ├── screenshots/
│   ├── stage/            # pictures of the bar, for browsers without WebGL
│   └── og-image.png
├── scripts/              # prerendering, SEO check, stills, local Supabase
├── src/
│   ├── app/              # the web app
│   ├── components/       # one file per section, with its CSS beside it
│   ├── stage/            # the barbell and the phones' bodies: plates, geometry, shaders, camera
│   ├── App.tsx           # the order of the sections, and in-page links
│   ├── config.ts         # copy, links, FAQ, sample data, accents
│   ├── flood.ts          # the transition that spreads a new look
│   ├── follow.ts         # the one place that reads the scroll position
│   ├── history.ts
│   ├── hold.ts           # keeps the page still while a timed move plays
│   ├── index.css         # base shared with the web app
│   ├── records.ts        # the app's 1RM and record rules, for the demo
│   ├── releases.ts
│   ├── site.css          # design tokens and shared styles of the page
│   ├── visit.ts          # what the visitor did on the page, in memory only
│   └── wheel.ts          # tells a wheel that moves in clicks from a trackpad
├── index.html
├── package.json
└── vite.config.ts
```

## Getting Started

### Prerequisites

- Node.js 22.12+ (recommended) or 20.19+
- npm, pnpm, or yarn

### Installation

```bash
git clone https://github.com/AalishMS/OpenGym-Product-Page.git
cd OpenGym-Product-Page
npm install
```

### Development

```bash
npm run dev
```

Starts the local development server at `http://localhost:5173`.

### Production Build

```bash
npm run build
```

Compiles TypeScript, bundles production assets, and pre-renders the homepage and release history into `dist/`. Both pages deliver their content before JavaScript runs; React hydrates the static HTML to enable interactive previews.

To test the production build locally:

```bash
npm run preview
```

### Linting

```bash
npm run lint
```

Runs Oxlint across the project.

## Configuration

Site copy, download links, sample workouts, FAQ items, and theme palettes are defined in [`src/config.ts`](./src/config.ts). Update this file to modify content without changing component code.

## Related Links

- [OpenGym Mobile App](https://github.com/AalishMS/OpenGym) — Flutter mobile application repository
- [OpenGym Releases](https://github.com/AalishMS/OpenGym/releases/latest) — Latest Android APK downloads
- [OpenGym JSON Editor](https://github.com/AalishMS/OpenGym-JSON-Editor-) — Web tool for editing workout JSON files

## License

This project is open-source under the MIT License.

## Search and AI search

SEO copy, the canonical origin (`meta.siteUrl`), social image, and product facts
are configured in `src/config.ts`. `src/seo.ts` builds per-page titles,
descriptions, canonical URLs, social previews, and JSON-LD from that source.
The FAQ schema uses the same questions and answers as the visible FAQ. The
schema describes the free Android app without invented ratings or reviews.
FAQ markup helps describe the content; it does not promise Google FAQ rich results.

`npm run build` generates:

- `dist/index.html`: the complete product page, including installation and FAQ.
- `dist/releases/index.html`: a separate, indexable release history.
- `dist/robots.txt`: permits search crawling, including OpenAI and Claude search/retrieval agents. The existing general allow policy is preserved.
- `dist/sitemap.xml`: lists the two canonical pages. It omits `lastmod` rather than presenting an app release date as the date a page changed.
- `dist/llms.txt`: an optional plain-text product and source guide. It is not a ranking directive or a requirement for Google, ChatGPT, or Claude.

The build uses the checked-in release snapshot with no external network calls.
Visitors can still receive newer release data from GitHub after hydration.
Update `src/releases.ts` and rebuild when publishing updated release content
for crawlers. Old `#/releases` bookmarks redirect to `/releases/` in the browser.
Serve the entire `dist/` directory so `/releases/` resolves to its generated
`index.html`; do not rewrite that route to the homepage.

Run `npm run check:seo` after a production build to check pre-rendered content,
FAQ/schema consistency, canonical URLs, sitemap entries, crawler directives,
and local links and assets.

After deployment:

1. Confirm `meta.siteUrl` matches the production domain before building. Update it when moving to a custom domain.
2. Verify the property in Google Search Console and Bing Webmaster Tools, submit `/sitemap.xml`, and inspect both public URLs. Check the available Google generative AI visibility controls/reports in Search Console.
3. Use Google's Rich Results Test and Schema.org Validator to inspect the deployed structured data. No ratings are fabricated to satisfy software-app rich-result eligibility.
4. Ensure hosting/CDN rules permit public pages and assets for Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, and Claude-User. A robots allow rule does not bypass a firewall or authentication.

These changes improve accessibility to crawlers and help describe the product;
indexing, rankings, and inclusion in AI-generated answers remain up to each service.

Official guidance:
[Google AI search optimization](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide),
[OpenAI crawlers](https://developers.openai.com/api/docs/bots), and
[Anthropic crawlers](https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler).

## Security headers

`vercel.json` sends a content security policy with every page: scripts only
from the site itself, requests only to the account server and GitHub's list of
releases, and no other site may show a page in a frame. After editing the
inline script of `index.html` or `app/index.html`, or adding a font, picture,
script or request from another address, change both policies there (the second
one is for previews, which load Vercel's toolbar). `src/headers.test.ts` prints
the hash an edited script needs, and holds the address the site lives at.
