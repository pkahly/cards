import { bestMove, makePlayer, mean } from '../../computer.js';
import { RANKS } from '../../deck.js';
import { isMatch, sumColumns } from '../../grid.js';
import { cardValue, rules } from './game.js';

const UNKNOWN_VALUE = mean(RANKS.map(cardValue));

const slotValue = (slot) => (slot.up ? cardValue(slot.card) : UNKNOWN_VALUE);

/** Expected score, valuing face-down cards at the deck average. */
const estimate = (grid) => sumColumns(grid, rules.columns, (column) =>
  (isMatch(column, rules) ? 0 : slotValue(column[0]) + slotValue(column[1])));

/** Expected improvement from having `card` face up at `index`. */
const gainAt = (grid, index, card) => estimate(grid) - estimate(grid.with(index, { card, up: true }));

const bestSwap = (grid, card) =>
  bestMove(grid, (slot) => !slot.cleared, (index) => gainAt(grid, index, card));

/** Takes the discard only when it beats the average gain from a random card. */
export function chooseDraw(grid, discardTop) {
  const { gain } = bestSwap(grid, discardTop);
  const stockGain = mean(RANKS.map((rank) => Math.max(0, bestSwap(grid, rank).gain)));
  return gain > 0 && gain >= stockGain ? 'discard' : 'stock';
}

/** Returns the position to replace, or null to discard the card. */
export function choosePlacement(grid, card) {
  const { index, gain } = bestSwap(grid, card);
  return gain > 0 ? index : null;
}

/** Returns the face-down position with the best average result when turned over. */
export const chooseFlip = (grid) =>
  bestMove(grid, (slot) => !slot.up, (index) => mean(RANKS.map((rank) => gainAt(grid, index, rank)))).index;

export const { draw, place } = makePlayer({ chooseDraw, choosePlacement, chooseFlip });

export function playTurn(game) {
  draw(game);
  place(game);
}
