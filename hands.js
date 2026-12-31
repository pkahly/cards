/** Poker hands, shared by the games that rank them. */
import { rankName } from './deck.js';

export const HAND_SIZE = 5;

/** Ranks from low to high, with the ace also below the two. */
export const ORDER = 'A23456789TJQKA';
const HIGH_ACE = ORDER.length - 1;
const LOW_ACE = 0;
const nameOf = (value) => rankName(ORDER[value]);
export const rankValue = ([rank]) => ORDER.lastIndexOf(rank);

/**
 * Hands from worst to best, each named from its rank values, most repeated first.
 * @type {{ type: string, name: (values: number[]) => string }[]}
 */
const HANDS = [
  { type: 'highCard', name: ([high]) => `${nameOf(high)} high` },
  { type: 'pair', name: ([pair]) => `pair of ${nameOf(pair)}s` },
  { type: 'twoPair', name: ([high, low]) => `two pair, ${nameOf(high)}s and ${nameOf(low)}s` },
  { type: 'three', name: ([three]) => `three ${nameOf(three)}s` },
  { type: 'straight', name: ([high]) => `straight to the ${nameOf(high)}` },
  { type: 'flush', name: ([high]) => `flush, ${nameOf(high)} high` },
  { type: 'fullHouse', name: ([three, pair]) => `full house, ${nameOf(three)}s over ${nameOf(pair)}s` },
  { type: 'four', name: ([four]) => `four ${nameOf(four)}s` },
  { type: 'straightFlush', name: ([high]) => (high === HIGH_ACE ? 'royal flush' : `straight flush to the ${nameOf(high)}`) },
];
const LEVELS = Object.fromEntries(HANDS.map(({ type }, level) => [type, level]));
/** Hands with a repeated rank, by how often each rank appears. */
const GROUPED = { 2111: 'pair', 221: 'twoPair', 311: 'three', 32: 'fullHouse', 41: 'four', 21: 'pair', 3: 'three' };

/** Returns the `type` of a hand of three or five cards, and `values` that break ties within it. */
export function classify(cards) {
  const counts = new Map();
  for (const card of cards) counts.set(rankValue(card), (counts.get(rankValue(card)) ?? 0) + 1);
  const groups = [...counts].sort(([a, m], [b, n]) => n - m || b - a);
  const values = groups.map(([value]) => value);
  const grouped = GROUPED[groups.map(([, count]) => count).join('')];
  if (grouped) return { type: grouped, values };
  if (cards.length < HAND_SIZE) return { type: 'highCard', values };

  const flush = cards.every(([, suit]) => suit === cards[0][1]);
  const [high, second, , , low] = values;
  const wheel = high === HIGH_ACE && second === LOW_ACE + HAND_SIZE - 1;
  const straight = wheel || high - low === HAND_SIZE - 1;
  if (straight) return { type: flush ? 'straightFlush' : 'straight', values: [wheel ? second : high] };
  return { type: flush ? 'flush' : 'highCard', values };
}

/** Returns the difference at the first place where two lists of numbers differ, counting missing numbers as 0. */
export function compareValues(a, b) {
  const length = Math.max(a.length, b.length);
  return Array.from({ length }, (_, i) => (a[i] ?? 0) - (b[i] ?? 0)).find((difference) => difference !== 0) ?? 0;
}

/** Positive if `a` beats `b`, negative if it loses, and 0 if they tie. */
export function compareHands(a, b) {
  const [first, second] = [classify(a), classify(b)];
  return LEVELS[first.type] - LEVELS[second.type] || compareValues(first.values, second.values);
}

export function handName(cards) {
  const { type, values } = classify(cards);
  return HANDS[LEVELS[type]].name(values);
}

/** Returns a number that is higher for better hands. Its whole part is the type's level, and its fraction breaks ties. */
export function handScore(cards) {
  const { type, values } = classify(cards);
  return values.reduce((score, value, i) => score + value / ORDER.length ** (i + 1), LEVELS[type]);
}
