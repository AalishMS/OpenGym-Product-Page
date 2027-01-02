# Repository Guidelines

## Project Structure & Module Organization

This repository contains the OpenGym product and download website, built with React 19, TypeScript, and Vite. Application code lives in `src/`: `main.tsx` boots the app, `App.tsx` assembles page sections, and `config.ts` centralizes copy, links, FAQ content, sample data, and theme palettes. Keep reusable page sections in `src/components/`, pairing each component with its CSS file (for example, `Hero.tsx` and `Hero.css`). `src/stage/` is the 3D barbell, the bodies of the phones, and the plate maths. Static files belong in `public/`; app captures are stored in `public/screenshots/`. Production output is generated in `dist/` and must not be committed.

`film/` makes the film on the page (`src/components/Film.tsx`, `public/film/`) and is not part of the build: it has its own `package.json` and `README.md`. What it says about the app is in `config.film`, whose description has to match what is on screen.

The signed-in web app is a separate entry: `app/index.html` boots `src/app/main.tsx`, and everything under `src/app/` belongs to it (`data/` for the account's rows, the rules shared with the Android app and their tests, `screens/`, `ui/` for its controls and charts, `auth/`, `lib/`, and one stylesheet, `app.css`, scoped by `html[data-og-app]` and `.og-` class names). It shares only `src/index.css` (typefaces and reset), `src/config.ts` and `src/components/previewTone.ts` (the app's colour solver) with the marketing page, whose own tokens and styles are in `src/site.css`. It is not prerendered and must stay out of the sitemap. `README.md` has its data rules and local setup.

## Build, Test, and Development Commands

- `npm ci` installs the exact dependency versions recorded in `package-lock.json`.
- `npm run dev` starts Vite's development server, normally at `http://localhost:5173`.
- `npm run lint` runs Oxlint with the React and TypeScript rules in `.oxlintrc.json`.
- `npm run build` type-checks with `tsc -b` and creates the production bundle in `dist/`.
- `npm run preview` serves the built site for a final local check.
- `npm test` runs Vitest. The account tests write to a Supabase stack, so they run only when `.env.local` points at `127.0.0.1` (`scripts/local-supabase.sh start`) and are skipped otherwise.
- `npm run check:seo` checks the built pages: the sitemap, metadata, and that every local link resolves.

Run lint and build before opening a pull request.

## Coding Style & Naming Conventions

Use two-space indentation, single-quoted imports and strings, semicolons, and trailing commas where the surrounding code uses them. Name React components and their files in PascalCase (`Installation.tsx`); use camelCase for functions, variables, and configuration keys. Keep component-specific styles beside the component, use descriptive kebab-case CSS classes, and prefer existing custom properties from `src/site.css` over new hard-coded colors. Give a section its colors with `data-ground` (`accent`, `paper` or `night`), and check it with a light and a dark accent in both appearances. Preserve meaningful image alt text. Update `src/config.ts` for content changes instead of duplicating content inside components.

## Motion

`README.md` explains how the page is built. When you change it, keep these true:

- The server renders each section finished. A section that animates starts over after hydration, behind `useMedia('(prefers-reduced-motion: no-preference)')`, so reduced motion and no-script visitors never see an unfinished state.
- A figure or headline that names a load is as heavy as that load: use `typeAxes` from `src/stage/plates.ts`.
- Per-frame values go on the element that uses them. A custom property set higher up restyles everything below it on every frame.
- Read the scroll position through `src/follow.ts` instead of adding scroll listeners or measuring on every frame. The page scrolls by itself and no script moves it, except `src/hold.ts`: while the dive or a turn plays it keeps the page in place, at the middle of the chapter it turns to, and only while everything on the screen is pinned, so nothing is seen to move. Home, End and links within the page pass.
- Animate with `transform` and `opacity`, or run a transition once: tying a font's weight or a layout property to the scroll makes phones skip frames.
- Easing the weight of type is a new cut of the typeface, a layout and a redraw on every step. Keep it to titles (`Title.tsx`), once each and in the twelve steps of `--cuts`; the largest figures change at once. A line that gets heavier gets wider too, so it reserves its loaded width and never pushes at its neighbours.
- Work that only someone who has stopped can see (the history playing, its pictures loading) waits for `whenCalm` in `src/follow.ts`.
- Draw repeated SVG details as rectangles or a pattern, not as one path of many separate pieces: Chromium drops other parts of the page when several tabs share the graphics card.
- After changing the bar, or its first or last shot in `src/stage/shots.ts`, run `node scripts/render-stills.mjs` to retake the pictures that stand in for it and the social preview.

## Testing Guidelines

Vitest covers the web app's data layer (`src/app/data/*.test.ts`) and, on the marketing page, the rules it borrows from the app: records and estimated 1RM (`src/records.test.ts`) and plate loading (`src/stage/plates.test.ts`). The rest of the marketing page has no automated tests. Treat `npm run lint`, `npm test`, and `npm run build` as required checks. A change to how the web app writes rows needs the account tests run against the local stack, since a wrong row reaches the user's phone. For UI changes, inspect desktop and mobile layouts, keyboard navigation, external links, reduced motion, the page without JavaScript, and the production preview. Add screenshots to the pull request when appearance changes.

## Commit & Pull Request Guidelines

Follow the Conventional Commit style visible in history: `feat:`, `fix:`, `docs:`, or `chore:` followed by a short imperative summary. Keep commits focused. Pull requests should explain the user-facing change, list verification performed, link any relevant issue, and include before/after images for visual work. Do not include `node_modules/`, `dist/`, local environment files, or unrelated screenshot updates.
