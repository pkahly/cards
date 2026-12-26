import { makeDeck, rankName, shuffle } from '../../deck.js';

const HAND_SIZE = 5;
const START_MONEY = 100;
const ANTE = 5;
/** The size of a bet or raise before and after the draw. */
const BET_SIZES = [5, 10];
const MAX_RAISES = 4;

/** Ranks from low to high, with the ace also below the two. */
const ORDER = 'A23456789TJQKA';
const HIGH_ACE = ORDER.length - 1;
const LOW_ACE = 0;
const nameOf = (value) => rankName(ORDER[value]);
export const rankValue = ([rank]) => ORDER.lastIndexOf(rank);

/** Hands from worst to best, each named from its rank values, most repeated first. */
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
const GROUPED = { 2111: 'pair', 221: 'twoPair', 311: 'three', 32: 'fullHouse', 41: 'four' };

/** Returns the hand's `type`, and `values` that break ties within it. */
export function classify(cards) {
  const counts = new Map();
  for (const card of cards) counts.set(rankValue(card), (counts.get(rankValue(card)) ?? 0) + 1);
  const groups = [...counts].sort(([a, m], [b, n]) => n - m || b - a);
  const values = groups.map(([value]) => value);
  const grouped = GROUPED[groups.map(([, count]) => count).join('')];
  if (grouped) return { type: grouped, values };

  const flush = cards.every(([, suit]) => suit === cards[0][1]);
  const [high, second, , , low] = values;
  const wheel = high === HIGH_ACE && second === LOW_ACE + HAND_SIZE - 1;
  const straight = wheel || high - low === HAND_SIZE - 1;
  if (straight) return { type: flush ? 'straightFlush' : 'straight', values: [wheel ? second : high] };
  return { type: flush ? 'flush' : 'highCard', values };
}

/** Positive if `a` beats `b`, negative if it loses, and 0 if they tie. */
export function compareHands(a, b) {
  const [first, second] = [classify(a), classify(b)];
  const level = LEVELS[first.type] - LEVELS[second.type];
  if (level !== 0) return level;
  return first.values.map((value, i) => value - second.values[i]).find((difference) => difference !== 0) ?? 0;
}

export function handName(cards) {
  const { type, values } = classify(cards);
  return HANDS[LEVELS[type]].name(values);
}

const newPlayer = () => ({ money: START_MONEY, cards: [], bet: 0, raises: 0, drew: null });

/**
 * Phases: `deal` before each hand, `bet` and `draw` while the player whose `turn` it is acts,
 * and `gameOver` once a player has no money. A player's `money` excludes their `bet` in the pot,
 * `raises` counts their bets and raises this betting round, and `drew` is how many cards they replaced.
 * `acted` counts the players who have acted since the last raise.
 */
export const createGame = ({ rng = Math.random } = {}) => ({
  rng, phase: 'deal', hands: 0, dealer: 1, turn: 0, acted: 0, deck: [], players: [newPlayer(), newPlayer()], action: null, result: null,
});

/** Whether leaving would lose progress. */
export const isActive = ({ hands, phase }) => hands > 0 && phase !== 'gameOver';

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const sides = ({ players, turn }) => [players[turn], players[1 - turn]];
const hasDrawn = ({ players }) => players.every(({ drew }) => drew !== null);

export const pot = ({ players }) => sum(players.map(({ bet }) => bet));

export function toCall(game) {
  const [me, rival] = sides(game);
  return rival.bet - me.bet;
}

/** How much the next bet or raise adds, limited to what both players can pay, or 0 if there can be none. */
export function raiseAmount(game) {
  const [me, rival] = sides(game);
  if (game.phase !== 'bet' || me.raises + rival.raises >= MAX_RAISES) return 0;
  return Math.min(BET_SIZES[Number(hasDrawn(game))], me.money - toCall(game), rival.money);
}

export const canRaise = (game) => raiseAmount(game) > 0;
export const canFold = (game) => game.phase === 'bet' && toCall(game) > 0;

function pay(player, amount) {
  player.money -= amount;
  player.bet += amount;
}

function record(game, type, amount = 0) {
  game.action = { player: game.turn, type, amount };
}

/** Takes the antes and deals from the end of the deck, starting with the player who acts first. */
export function deal(game, deck = shuffle(makeDeck(), game.rng)) {
  assertLegal(game.phase === 'deal', 'deal');
  for (const player of game.players) {
    Object.assign(player, { cards: [], drew: null });
    pay(player, ANTE);
  }
  Object.assign(game, { deck, action: null, result: null });
  game.hands++;
  for (let i = 0; i < HAND_SIZE; i++) {
    for (const player of [1 - game.dealer, game.dealer]) game.players[player].cards.push(deck.pop());
  }
  startBetting(game);
}

function startBetting(game) {
  Object.assign(game, { phase: 'bet', turn: 1 - game.dealer, acted: 0 });
  for (const player of game.players) player.raises = 0;
  if (!canRaise(game)) endBetting(game);
}

function endBetting(game) {
  if (hasDrawn(game)) showDown(game);
  else Object.assign(game, { phase: 'draw', turn: 1 - game.dealer });
}

/** Matches the rival's bet, or checks if there is nothing to match. */
export function call(game) {
  assertLegal(game.phase === 'bet', 'call');
  const amount = toCall(game);
  pay(game.players[game.turn], amount);
  record(game, amount > 0 ? 'call' : 'check', amount);
  game.acted++;
  game.turn = 1 - game.turn;
  if (game.acted === game.players.length) endBetting(game);
}

/** Matches the rival's bet, if any, and bets more. */
export function raise(game) {
  assertLegal(canRaise(game), 'raise');
  const [me] = sides(game);
  const [owed, amount] = [toCall(game), raiseAmount(game)];
  pay(me, owed + amount);
  me.raises++;
  record(game, owed > 0 ? 'raise' : 'bet', amount);
  game.acted = 1;
  game.turn = 1 - game.turn;
}

export function fold(game) {
  assertLegal(canFold(game), 'fold');
  record(game, 'fold');
  finishHand(game, 1 - game.turn, true);
}

/** Replaces the cards at `indices`. */
export function drawCards(game, indices) {
  const [me] = sides(game);
  const valid = new Set(indices).size === indices.length && indices.every((index) => index in me.cards);
  assertLegal(game.phase === 'draw' && valid, `replace cards ${indices}`);
  for (const index of indices) me.cards[index] = game.deck.pop();
  me.drew = indices.length;
  record(game, 'draw', me.drew);
  if (hasDrawn(game)) startBetting(game);
  else game.turn = 1 - game.turn;
}

function showDown(game) {
  const difference = compareHands(...game.players.map(({ cards }) => cards));
  finishHand(game, difference === 0 ? null : difference > 0 ? 0 : 1, false);
}

/** Pays the pot to the winner, or half to each player if `winner` is null. */
function finishHand(game, winner, folded) {
  const { players } = game;
  game.result = { winner, pot: pot(game), folded };
  players.forEach((player, index) => {
    if (winner === null) player.money += game.result.pot / players.length;
    else if (winner === index) player.money += game.result.pot;
  });
  for (const player of players) player.bet = 0;
  game.dealer = 1 - game.dealer;
  game.phase = players.some(({ money }) => money === 0) ? 'gameOver' : 'deal';
}
