/**
 * Rules shared by the solitaire games. A game's `piles` are lists of `{ card, up }`
 * ending with the top card, and include a foundation for each suit.
 */
import { RANKS, SUITS } from './deck.js';

export const rankOf = ({ card }) => RANKS.indexOf(card[0]);
const isRed = ({ card }) => card[1] === 'H' || card[1] === 'D';

/** Whether a card can go on `below` in a column: one rank lower, in the other color. */
export const isNextDown = (slot, below) => isRed(slot) !== isRed(below) && rankOf(slot) === rankOf(below) - 1;

/** Whether the card at `from` is its pile's top card and the next one for the foundation `suit`. */
export function fitsFoundation({ piles }, from, suit) {
  const source = piles[from.pile];
  const slot = source[from.index];
  return from.index === source.length - 1 && slot.card[1] === suit && rankOf(slot) === piles[suit].length;
}

/** Saves the state for undo and counts a move. */
export function startMove(game) {
  game.past.push({ piles: structuredClone(game.piles), moves: game.moves });
  game.moves++;
}

/** Returns to the state before the last move. Returns false if there is none. */
export function undo(game) {
  if (game.past.length === 0) return false;
  Object.assign(game, game.past.pop());
  return true;
}

/** Moves a card and those on top of it, then turns over the card beneath. */
export function moveCards(game, from, to) {
  startMove(game);
  const source = game.piles[from.pile];
  game.piles[to].push(...source.splice(from.index));
  if (source.length > 0) source.at(-1).up = true;
}

/** Moves the top card of one of the `sources` to its foundation. Returns false if none can go. */
export function moveHome(game, sources) {
  for (const pile of sources) {
    const from = { pile, index: game.piles[pile].length - 1 };
    const to = from.index >= 0 && SUITS.find((suit) => fitsFoundation(game, from, suit));
    if (to) {
      moveCards(game, from, to);
      return true;
    }
  }
  return false;
}

export const isWon = ({ piles }) => SUITS.every((suit) => piles[suit].length === RANKS.length);

/** Whether leaving would lose progress. */
export const isActive = (game) => game.moves > 0 && !isWon(game);
