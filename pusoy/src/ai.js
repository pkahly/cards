import { handScore } from '../../hands.js';
import { LOTS, declare, findNatural, setHands } from './game.js';

/**
 * The chance that each type of hand beats a random rival's hand in the same lot, for the lowest and
 * highest hands of the type. Types go from high card to straight flush. Measured by self-play.
 */
const CHANCES = {
  front: [[0, 0.32], [0.42, 0.95], [1, 1], [1, 1]],
  middle: [[0, 0.02], [0.02, 0.35], [0.42, 0.65], [0.65, 0.73], [0.73, 0.92], [0.92, 0.98], [0.99, 1], [1, 1], [1, 1]],
  back: [[0, 0], [0, 0.03], [0.03, 0.14], [0.14, 0.14], [0.14, 0.32], [0.32, 0.55], [0.63, 0.97], [0.97, 0.99], [0.99, 1]],
};

function winChance(lot, score) {
  const level = Math.floor(score);
  const [low, high] = CHANCES[lot][level];
  return low + (high - low) * (score - level);
}

/** Lists the hands of `size` cards as `{ cards, mask, score }`, where `mask` has a bit for each card's position. */
function combinations(cards, size) {
  const all = [];
  const pick = (chosen, mask, from) => {
    if (chosen.length === size) {
      all.push({ cards: chosen, mask, score: handScore(chosen) });
      return;
    }
    for (let i = from; i < cards.length; i++) pick([...chosen, cards[i]], mask | (1 << i), i + 1);
  };
  pick([], 0, 0);
  return all;
}

/** Returns the hands, in order, that should beat the most hands of a rival. */
export function chooseHands(cards) {
  const fives = combinations(cards, 5);
  const byMask = new Map(fives.map((hand) => [hand.mask, hand]));
  const everyCard = (1 << cards.length) - 1;
  let best = { chance: -1 };
  for (const front of combinations(cards, 3)) {
    for (const middle of fives) {
      if (middle.mask & front.mask || middle.score < front.score) continue;
      const back = byMask.get(everyCard ^ front.mask ^ middle.mask);
      if (back.score < middle.score) continue;
      const hands = { front, middle, back };
      const chance = LOTS.reduce((total, lot) => total + winChance(lot, hands[lot].score), 0);
      if (chance > best.chance) best = { chance, hands };
    }
  }
  return Object.fromEntries(LOTS.map((lot) => [lot, best.hands[lot].cards]));
}

/** Declares a natural, or sets the best hands. */
export function playHands(game, seat) {
  const { cards } = game.players[seat];
  if (findNatural(cards)) declare(game, seat);
  else setHands(game, seat, chooseHands(cards));
}
