/**
 * How exercise search reads a name, by the app's rule
 * (`exercise_search.dart`). It only ever finds candidates to choose from:
 * which exercise a name *is* stays with `normalizeName`, which guesses nothing.
 */
const NOT_WORD = /[^\p{L}\p{M}\p{N}]+/u;

/** Short and spelled-out words for the same thing. */
const SAME_WORD = new Map([
  ['db', 'dumbbell'],
  ['bb', 'barbell'],
  ['one', 'single'],
  ['1', 'single'],
  ['flye', 'fly'],
  ['calves', 'calf'],
]);

function singular(word: string): string {
  if (word.length < 3 || !word.endsWith('s') || word.endsWith('ss')) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  return word.slice(0, /(ss|ch|sh|x|y)es$/.test(word) ? -2 : -1);
}

/** The words of [text]: lower case, in the singular, however they were spaced or hyphenated. */
export const searchWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(NOT_WORD)
    .filter((word) => word !== '')
    .map((word) => SAME_WORD.get(word) ?? singular(word));

/**
 * Whether [label] has every word of [query] (`searchWords`), in any order and
 * with or without the spaces. A word may be only the start of one, as it is
 * while it is being typed. From four letters it may be any part of one, so
 * `lat pull down` finds `Lat Pulldown`, while `lat` doesn't find `Flat`.
 */
export function matchesWords(query: readonly string[], label: string): boolean {
  if (query.length === 0) return false;
  const candidate = searchWords(label);
  const fromEachWord = candidate.map((_, index) => candidate.slice(index).join(''));
  return query.every((word) => fromEachWord.some((rest) => (word.length < 4 ? rest.startsWith(word) : rest.includes(word))));
}

/**
 * How alike [query] (`searchWords`) and [label] are, from 0 to 1: the share of
 * their words they have in common, where a misspelt word counts in part, or
 * how alike they are written as one word.
 */
export function likeness(query: readonly string[], label: string): number {
  const spelled = searchWords(label);
  const wanted = new Set(query);
  const candidate = new Set(spelled);
  if (wanted.size === 0 || candidate.size === 0) return 0;
  let shared = 0;
  for (const word of wanted) shared += Math.max(...[...candidate].map((other) => alike(word, other)));
  return Math.max(shared / (wanted.size + candidate.size - shared), alike(query.join(''), spelled.join('')));
}

function alike(a: string, b: string): number {
  if (a === b) return 1;
  const share = 1 - edits(a, b) / Math.max(a.length, b.length);
  return share < 0.7 ? 0 : share;
}

/** The typing slips between [a] and [b]: a letter missing, added, wrong or swapped with its neighbour. */
function edits(a: string, b: string): number {
  let before = new Array<number>(b.length + 1).fill(0);
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = new Array<number>(b.length + 1).fill(i);
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}
