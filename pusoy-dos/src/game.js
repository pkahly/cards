import { SUIT_NAMES, cardName, makeDeck, rankName, shuffle } from '../../deck.js';
import { HAND_SIZE, ORDER, classify, compareValues, handName, handScore, rankValue } from '../../hands.js';
import { settle } from '../../payments.js';

const PLAYERS = 4;
const START_MONEY = 100;
/** Ranks and suits from lowest to highest. */
const RANKS = '3456789TJQKA2';
const SUITS = 'CSHD';
const LOWEST = '3C';

/** @param {string} card */
const rankOf = ([rank]) => RANKS.indexOf(rank);
const suitOf = ([, suit]) => SUITS.indexOf(suit);
/** A card's place in the deck, from 0 for the lowest. */
export const cardValue = (card) => rankOf(card) * SUITS.length + suitOf(card);
const highest = (values) => Math.max(...values);
const without = (cards, removed) => cards.filter((card) => !removed.includes(card));

/** Sorts from low to high. */
export const sortHand = (cards) => cards.toSorted((a, b) => cardValue(a) - cardValue(b));

/** How to compare two hands of five cards of the same type. */
function tieBreak(cards) {
  const { type, values: [value] } = classify(cards);
  if (type === 'flush') return [suitOf(cards[0]), highest(cards.map(rankOf))];
  if (type === 'fullHouse' || type === 'four') return [rankOf(ORDER[value])];
  return [value, suitOf(cards.find(([rank]) => rank === ORDER[value]))];
}

const STRAIGHT_LEVEL = Math.floor(handScore(['3C', '4C', '5C', '6C', '7D']));

/** Returns numbers that rank a play among those of as many cards, the most important first, or null if it is not one. */
export function playValues(cards) {
  if (cards.length === HAND_SIZE) {
    const level = Math.floor(handScore(cards));
    return level >= STRAIGHT_LEVEL ? [level, ...tieBreak(cards)] : null;
  }
  const isSet = cards.length >= 1 && cards.length <= 3 && cards.every(([rank]) => rank === cards[0][0]);
  return isSet ? [rankOf(cards[0]), highest(cards.map(suitOf))] : null;
}

/** Whether play `a` beats `b`. */
export const beats = (a, b) => a.length === b.length && compareValues(playValues(a), playValues(b)) > 0;

export function playName(cards) {
  const rank = rankName(cards[0][0]);
  if (cards.length === 1) return cardName(cards[0]);
  if (cards.length === 2) return `pair of ${rank}s`;
  if (cards.length === 3) return `three ${rank}s`;
  return classify(cards).type === 'flush' ? `flush of ${SUIT_NAMES[cards[0][1]]}` : handName(cards);
}

/** Lists the choices of `size` cards, in order. */
function choose(cards, size) {
  if (size === 0) return [[]];
  return cards.flatMap((card, i) => choose(cards.slice(i + 1), size - 1).map((rest) => [card, ...rest]));
}

/** Lists every play in a hand, of the given numbers of cards, from low to high cards. */
export function playsIn(hand, sizes = [1, 2, 3, HAND_SIZE]) {
  const sorted = sortHand(hand);
  return sizes.flatMap((size) => choose(sorted, size)).filter(playValues);
}

/**
 * @typedef {{ player: number, cards: string[] }} Trick
 * @typedef {{ player: number, type: string, cards?: string[] }} Action
 * @typedef {{ winner: number, deuces: number, payments: number[] }} Result
 */

/**
 * Phases: `deal` before each hand, `play` during it, and `gameOver` once a player has no money.
 * `trick` is the play to beat and its player, null when the next player leads. `opening` is true until
 * the hand's first play. `passed` lists the players whose latest action in this trick is a pass.
 */
export const createGame = ({ rng = Math.random } = {}) => ({
  rng, phase: 'deal', hands: 0, players: Array.from({ length: PLAYERS }, () => ({ money: START_MONEY, hand: [] })),
  turn: 0, opening: false, trick: /** @type {Trick | null} */ (null), passed: /** @type {number[]} */ ([]),
  action: /** @type {Action | null} */ (null), result: /** @type {Result | null} */ (null),
});

/** Whether leaving would lose progress. */
export const isActive = ({ hands, phase }) => hands > 0 && phase !== 'gameOver';

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

/** Deals every card. The player with the lowest leads. */
export function deal(game) {
  assertLegal(game.phase === 'deal', 'deal');
  const deck = shuffle(makeDeck(), game.rng);
  game.players.forEach((player, seat) => { player.hand = deck.filter((_, i) => i % PLAYERS === seat); });
  const turn = game.players.findIndex(({ hand }) => hand.includes(LOWEST));
  Object.assign(game, { phase: 'play', turn, opening: true, trick: null, passed: [], action: null, result: null });
  game.hands++;
}

/** Whether a play in the hand of the player whose turn it is follows the play before it. */
const follows = ({ opening, trick }, cards) => (!opening || cards.includes(LOWEST)) && (!trick || beats(cards, trick.cards));

export const canPlay = (game, cards) => game.phase === 'play' && playValues(cards) !== null
  && cards.every((card) => game.players[game.turn].hand.includes(card)) && follows(game, cards);

export const canPass = ({ phase, trick }) => phase === 'play' && trick !== null;

/** Lists the plays that the player whose turn it is can make. */
export const options = (game) => playsIn(game.players[game.turn].hand, game.trick ? [game.trick.cards.length] : undefined)
  .filter((cards) => follows(game, cards));

export function play(game, cards) {
  assertLegal(canPlay(game, cards), `play ${cards.join(' ')}`);
  const { turn, players, passed } = game;
  players[turn].hand = without(players[turn].hand, cards);
  Object.assign(game, {
    opening: false, trick: { player: turn, cards }, passed: without(passed, [turn]), action: { player: turn, type: 'play', cards },
  });
  if (players[turn].hand.length === 0) finishHand(game);
  else game.turn = (turn + 1) % PLAYERS;
}

/** Passes. Once everyone else has passed in a row, the last to play leads. */
export function pass(game) {
  assertLegal(canPass(game), 'pass');
  const { turn, passed, trick } = game;
  game.action = { player: turn, type: 'pass' };
  game.passed = [...without(passed, [turn]), turn];
  game.turn = (turn + 1) % PLAYERS;
  if (game.turn === trick.player) Object.assign(game, { trick: null, passed: [] });
}

/** Each rival pays the winner a unit, doubled for each 2 in the last play. */
function finishHand(game) {
  const { players, trick: { player: winner, cards } } = game;
  const deuces = cards.filter(([rank]) => rank === '2').length;
  const units = players.map((_, seat) => (seat === winner ? PLAYERS - 1 : -1) * 2 ** deuces);
  const payments = settle(units, players.map(({ money }) => money));
  players.forEach((player, seat) => { player.money += payments[seat]; });
  game.result = { winner, deuces, payments };
  game.phase = players.some(({ money }) => money === 0) ? 'gameOver' : 'deal';
}
