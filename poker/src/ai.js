import { makeDeck } from '../../deck.js';
import { classify, compareHands, rankValue } from '../../hands.js';
import { call, canFold, canRaise, drawCards, fold, pot, raise, toCall } from './game.js';

const SAMPLES = 200;
/** How many hands to try when looking for one that draws as the rival did. */
const MAX_TRIES = 400;
const RAISE_CHANCE = 0.62;
const BLUFF_RATE = 0.1;
/** How much better than the pot's odds the chance of winning must be to call. */
const CALL_MARGIN = 0.05;

const PAT_HANDS = new Set(['straight', 'flush', 'fullHouse', 'straightFlush']);

/** Whether cards of different ranks need one more at either end to make a straight. */
function isOpenStraight(cards) {
  const values = cards.map(rankValue);
  return Math.max(...values) - Math.min(...values) === cards.length - 1 && !cards.some(([rank]) => rank === 'A');
}
const isFlush = (cards) => cards.every(([, suit]) => suit === cards[0][1]);

/** Returns the positions of the cards to replace. */
export function chooseDiscards(cards) {
  const { type, values: [high] } = classify(cards);
  if (PAT_HANDS.has(type)) return [];
  const positions = [...cards.keys()];
  if (type !== 'highCard') {
    return positions.filter((i) => cards.filter(([rank]) => rank === cards[i][0]).length === 1);
  }
  for (const isDraw of [isFlush, isOpenStraight]) {
    const spare = positions.find((i) => isDraw(cards.toSpliced(i, 1)));
    if (spare !== undefined) return [spare];
  }
  return positions.filter((i) => rankValue(cards[i]) !== high);
}

/** Moves `count` random cards to the front of `cards`, and returns them. */
function pick(cards, count, rng) {
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (cards.length - i));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards.slice(0, count);
}

const replace = (cards, discards, fresh) => cards.map((card, i) => (discards.includes(i) ? fresh.pop() : card));

/** Imagines a final hand for the rival that fits how many cards they `drew`, if known. */
function imagineRival(unseen, drew, rng) {
  // Nobody using `chooseDiscards` replaces all five cards.
  const expected = drew === null ? null : Math.min(drew, 4);
  for (let i = 1; ; i++) {
    const cards = pick(unseen, 10, rng);
    const hand = cards.splice(0, 5);
    const discards = chooseDiscards(hand);
    if (expected === null || discards.length === expected || i === MAX_TRIES) return replace(hand, discards, cards);
  }
}

/**
 * Estimates the chance of winning with `cards`, counting a tie as half. If `rivalDrew` is null, both
 * players have yet to draw. Each of the rival's raises makes them likelier to hold a good hand.
 */
export function winChance(cards, { rivalDrew = null, rivalRaises = 0, rng = Math.random } = {}) {
  const unseen = makeDeck().filter((card) => !cards.includes(card));
  const discards = rivalDrew === null ? chooseDiscards(cards) : [];
  let wins = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const mine = replace(cards, discards, pick(unseen, discards.length, rng));
    const available = unseen.filter((card) => !mine.includes(card));
    let best = imagineRival(available, rivalDrew, rng);
    for (let j = 0; j < rivalRaises; j++) {
      const other = imagineRival(available, rivalDrew, rng);
      if (compareHands(other, best) > 0) best = other;
    }
    const difference = compareHands(mine, best);
    wins += difference > 0 ? 1 : difference === 0 ? 0.5 : 0;
  }
  return wins / SAMPLES;
}

/** Returns the betting action to take: `raise`, `call` or `fold`. */
export function chooseBet(game) {
  const { players, turn, rng } = game;
  const { drew, raises } = players[1 - turn];
  const chance = winChance(players[turn].cards, { rivalDrew: drew, rivalRaises: raises, rng });
  const owed = toCall(game);
  const bluff = owed === 0 && rng() < BLUFF_RATE;
  if (canRaise(game) && (bluff || chance > RAISE_CHANCE)) return raise;
  return canFold(game) && chance < owed / (pot(game) + owed) + CALL_MARGIN ? fold : call;
}

export function playTurn(game) {
  if (game.phase === 'draw') drawCards(game, chooseDiscards(game.players[game.turn].cards));
  else chooseBet(game)(game);
}
