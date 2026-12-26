import { SUITS, makeDeck, shuffle } from '../../deck.js';
import { HAND_SIZE, ORDER, compareHands, compareValues, rankValue } from '../../hands.js';

const PLAYERS = 4;
const START_MONEY = 100;
/** What each unit is worth, in dollars. */
export const UNIT = 5;

/** The hands each player makes, from the weakest to the strongest. */
export const LOTS = ['front', 'middle', 'back'];
export const LOT_SIZES = { front: 3, middle: HAND_SIZE, back: HAND_SIZE };
const DEALT = 13;

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const without = (cards, removed) => cards.filter((card) => !removed.includes(card));

/** Sorts from high to low, then by suit. */
export const sortHand = (cards) => cards.toSorted((a, b) =>
  rankValue(b) - rankValue(a) || SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]));

/** Divides cards into the lots, filling the back first. */
export function divide(cards) {
  const [middle, front] = [HAND_SIZE, 2 * HAND_SIZE];
  return { front: cards.slice(front), middle: cards.slice(middle, front), back: cards.slice(0, middle) };
}

/** Whether no hand beats the one behind it. */
export const isInOrder = ({ front, middle, back }) => compareHands(front, middle) <= 0 && compareHands(middle, back) <= 0;

/** Returns the cards ordered as six pairs and an odd card, or null. */
function sixPairs(cards) {
  const pairs = [...Map.groupBy(cards, ([rank]) => rank).values()]
    .flatMap((group) => [group.slice(0, 2), group.slice(2, 4)]).filter(({ length }) => length === 2);
  return pairs.length === 6 ? [...pairs.flat(), ...without(cards, pairs.flat())] : null;
}

/** Returns the cards ordered as straights of the given sizes, each as high as possible in turn, or null. */
function straights(cards, [size, ...sizes] = [HAND_SIZE, HAND_SIZE, 3]) {
  if (!size) return [];
  for (let end = ORDER.length; end >= size; end--) {
    const straight = [...ORDER.slice(end - size, end)].map((rank) => cards.find((card) => card[0] === rank)).reverse();
    const rest = !straight.includes(undefined) && straights(without(cards, straight), sizes);
    if (rest) return [...straight, ...rest];
  }
  return null;
}

/** Returns the cards ordered as flushes of the given sizes, each as high as possible in turn, or null. */
function flushes(cards, [size, ...sizes] = [HAND_SIZE, HAND_SIZE, 3]) {
  if (!size) return [];
  const options = SUITS.flatMap((suit) => {
    const flush = cards.filter((card) => card[1] === suit).slice(0, size);
    const rest = flush.length === size && flushes(without(cards, flush), sizes);
    return rest ? [[...flush, ...rest]] : [];
  });
  return options.sort((a, b) => compareValues(b.map(rankValue), a.map(rankValue)))[0] ?? null;
}

/** Ways for all 13 cards to win at once, from lowest to highest, each finding its cards in order. */
const NATURALS = [
  { type: 'sixPairs', name: 'six pairs', units: 3, find: sixPairs, valuesOf: (cards) => cards.slice(0, 12).map(rankValue) },
  {
    type: 'threeStraights', name: 'three straights', units: 3, find: straights,
    valuesOf: (cards) => Object.values(divide(cards)).reverse().map(([high]) => rankValue(high)),
  },
  { type: 'threeFlushes', name: 'three flushes', units: 3, find: flushes, valuesOf: (cards) => cards.map(rankValue) },
  { type: 'dragon', name: 'dragon', units: 13, find: (cards) => (new Set(cards.map(rankValue)).size === DEALT ? cards : null), valuesOf: () => [] },
];

/** Returns the best natural in a player's 13 cards, or null. */
export function findNatural(cards) {
  for (const [level, { type, name, units, find, valuesOf }] of [...NATURALS.entries()].reverse()) {
    const found = find(sortHand(cards));
    if (found) return { type, name, units, hands: divide(found), values: [level + 1, ...valuesOf(found)] };
  }
  return null;
}

/** Positive if natural `a` beats `b`, negative if it loses, and 0 if they tie. Either can be null, for none. */
export const compareNaturals = (a, b) => compareValues(a?.values ?? [], b?.values ?? []);

/** Compares each of two players' hands: positive where `a` wins, negative where it loses. */
export const compareLots = (a, b) => Object.fromEntries(LOTS.map((lot) => [lot, compareHands(a[lot], b[lot])]));

/** Returns the units that player `a` wins from `b`, negative if they lose. */
function unitsWon(a, b) {
  const difference = compareNaturals(a.natural, b.natural);
  if (difference !== 0) return Math.sign(difference) * (difference > 0 ? a : b).natural.units;
  if (a.natural) return 0;
  return sum(Object.values(compareLots(a.hands, b.hands)).map(Math.sign));
}

const newPlayer = () => ({ money: START_MONEY, cards: [], hands: null, natural: null });

/**
 * Phases: `deal` before each hand, `arrange` until every player has set their hands, and `gameOver`
 * once a player has no money. `natural` is the natural that a player has declared.
 */
export const createGame = ({ rng = Math.random } = {}) => ({
  rng, phase: 'deal', rounds: 0, players: Array.from({ length: PLAYERS }, newPlayer), result: null,
});

/** Whether leaving would lose progress. */
export const isActive = ({ rounds, phase }) => rounds > 0 && phase !== 'gameOver';

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

/** Deals from the end of the deck. */
export function deal(game, deck = shuffle(makeDeck(), game.rng)) {
  assertLegal(game.phase === 'deal', 'deal');
  for (const player of game.players) Object.assign(player, { cards: [], hands: null, natural: null });
  for (let i = 0; i < DEALT; i++) for (const player of game.players) player.cards.push(deck.pop());
  Object.assign(game, { phase: 'arrange', result: null });
  game.rounds++;
}

function finish(game, seat, choice) {
  Object.assign(game.players[seat], choice);
  if (game.players.every(({ hands }) => hands)) showDown(game);
}

/** Sets a player's hands, given as the cards of each lot. */
export function setHands(game, seat, hands) {
  const { cards, hands: previous } = game.players[seat];
  const used = LOTS.flatMap((lot) => hands[lot]);
  const valid = LOTS.every((lot) => hands[lot].length === LOT_SIZES[lot])
    && new Set(used).size === DEALT && used.every((card) => cards.includes(card)) && isInOrder(hands);
  assertLegal(game.phase === 'arrange' && !previous && valid, 'set these hands');
  finish(game, seat, { hands });
}

/** Declares the natural in a player's cards. */
export function declare(game, seat) {
  const { cards, hands: previous } = game.players[seat];
  const natural = findNatural(cards);
  assertLegal(game.phase === 'arrange' && !previous && natural, 'declare a natural');
  finish(game, seat, { natural, hands: natural.hands });
}

/**
 * Turns the units each player won into dollars. Nobody pays more than their money, and the winners
 * share what is paid in proportion, in whole dollars, with the biggest winner taking the remainder.
 */
export function settle(units, money) {
  const payments = units.map((won, seat) => (won < 0 ? -Math.min(-won * UNIT, money[seat]) : 0));
  const paid = -sum(payments);
  const won = sum(units.filter((count) => count > 0));
  if (won === 0) return payments;
  units.forEach((count, seat) => { if (count > 0) payments[seat] = Math.floor(paid * count / won); });
  payments[units.indexOf(Math.max(...units))] -= sum(payments);
  return payments;
}

function showDown(game) {
  const { players } = game;
  const units = players.map((player) => sum(players.map((rival) => (rival === player ? 0 : unitsWon(player, rival)))));
  const payments = settle(units, players.map(({ money }) => money));
  players.forEach((player, seat) => { player.money += payments[seat]; });
  game.result = { units, payments };
  game.phase = players.some(({ money }) => money === 0) ? 'gameOver' : 'deal';
}
