/**
 * The film, in beats. It runs at 120 beats a minute and 60 frames a second, so
 * a beat is 30 frames. A shot is cut a little before its blow, which lands on
 * the beat itself.
 */
import { climb } from './shots/climb.js';
import { flashes, lineup } from './shots/colours.js';
import { drop } from './shots/drop.js';
import { end } from './shots/end.js';
import { lift } from './shots/lift.js';
import { heavier, record, setOne, setThree, setTwo, trend, weigh } from './shots/log.js';
import { macro } from './shots/macro.js';
import { plates } from './shots/plates.js';
import { reveal } from './shots/reveal.js';
import { summary } from './shots/summary.js';
import { words } from './shots/words.js';

export const FPS = 60;
export const BEATS = 64;
export const FRAMES = BEATS * 30;

export const shots = [
  { from: 0, to: 3.7, build: macro },
  { from: 3.7, to: 4.7, build: plates(25) },
  { from: 4.7, to: 5.7, build: plates(20) },
  { from: 5.7, to: 8, build: plates(15) },
  { from: 8, to: 15.7, build: reveal },
  { from: 15.7, to: 16.7, build: setOne },
  { from: 16.7, to: 17.7, build: setTwo },
  { from: 17.7, to: 18.9, build: setThree },
  { from: 18.9, to: 19.7, build: words([['One tap.', 19]]) },
  { from: 19.7, to: 21.7, build: weigh },
  { from: 21.7, to: 22.7, build: heavier },
  { from: 22.7, to: 23.7, build: record },
  { from: 23.7, to: 27.7, build: drop },
  { from: 27.7, to: 32, build: summary },
  { from: 32, to: 34, build: trend },
  { from: 34, to: 39.9, build: climb },
  { from: 39.9, to: 40.9, build: words([['No account.', 40]]) },
  { from: 40.9, to: 41.9, build: words([['No ads.', 41]], { ground: 'ink' }) },
  { from: 41.9, to: 42.9, build: words([['No paywall.', 42]], { ground: 'paper' }) },
  { from: 42.9, to: 43.9, build: words([['No signal?', 43]], { ground: 'ink', load: 0.06, from: 0, weak: true }) },
  { from: 43.9, to: 46, build: words([['No problem.', 44]], { load: 1 }) },
  { from: 46, to: 49.7, build: flashes },
  { from: 49.7, to: 52, build: lineup },
  { from: 52, to: 57, build: lift },
  { from: 57, to: 64, build: end },
];
