import { bestMove, makePlayer, mean } from '../../computer.js';
import { allUp, isMatch, sumColumns } from '../../grid.js';
import { CARDS, cardValue, makeDeck, revealCard, rules, scoreGrid } from './game.js';

const DECK = makeDeck();
export const UNKNOWN_VALUE = mean(DECK.map(cardValue));
const ODDS = CARDS.map((card) => ({ card, chance: DECK.filter((other) => other === card).length / DECK.length }));

/** Rough chance of completing a column that has two equal cards. */
const COMPLETION_CHANCE = 0.3;
/** Points the rival is expected to save on the last turn. */
const LAST_TURN_SAVING = 4;
/** Worth of ending a round while ahead, before the rival improves further. */
const CLOSING_BONUS = 5;

/** Average over the cards of the deck. */
const expected = (valueOf) => ODDS.reduce((sum, { card, chance }) => sum + chance * valueOf(card), 0);

const slotValue = ({ card, up }) => (up ? cardValue(card) : UNKNOWN_VALUE);

/** Points likely to be saved by completing the column. */
function promise(column) {
  const values = column.filter(({ up }) => up).map(({ card }) => cardValue(card));
  const pair = values.find((value, i) => values.indexOf(value) !== i) ?? 0;
  return COMPLETION_CHANCE * 2 * Math.max(0, pair);
}

/** Expected score, valuing face-down cards at the deck average. */
const estimate = (grid, lastTurn) => sumColumns(grid, rules.columns, (column) => {
  if (isMatch(column, rules)) return 0;
  return column.reduce((sum, slot) => sum + slotValue(slot), 0) - (lastTurn ? 0 : promise(column));
});

/** Expected result, higher being better, of ending the turn with `card` face up at `index`. */
function resultOf(grid, index, card, { rival, lastTurn }) {
  const next = grid.with(index, { card, up: true });
  if (lastTurn || !allUp(next)) return -estimate(next, lastTurn);
  const score = scoreGrid(next);
  const ahead = score < estimate(rival, true) - LAST_TURN_SAVING;
  return ahead ? CLOSING_BONUS - score : -Math.max(score, 2 * score);
}

const bestSwap = (grid, card, view) =>
  bestMove(grid, (slot) => !slot.cleared, (index) => resultOf(grid, index, card, view));

const bestFlip = (grid, view) =>
  bestMove(grid, (slot) => !slot.up, (index) => expected((card) => resultOf(grid, index, card, view)));

/** Takes the discard only when it beats the average result of a random card. */
export function chooseDraw(grid, discardTop, view) {
  const flipped = bestFlip(grid, view).gain;
  const stock = expected((card) => Math.max(flipped, bestSwap(grid, card, view).gain));
  // The discard must also beat turning over a card, which only follows a draw from the stock.
  const { gain } = bestSwap(grid, discardTop, view);
  return gain >= stock && gain >= flipped ? 'discard' : 'stock';
}

/** Returns the position to replace, or null to discard the card. */
export function choosePlacement(grid, card, view) {
  const { index, gain } = bestSwap(grid, card, view);
  return gain >= bestFlip(grid, view).gain ? index : null;
}

/** Returns the face-down position with the best average result when turned over. */
export const chooseFlip = (grid, view) => bestFlip(grid, view).index;

export const { draw, place } = makePlayer({ chooseDraw, choosePlacement, chooseFlip });

/** Turns over the first two cards. */
export function reveal(game) {
  for (const index of [0, 1]) revealCard(game, index);
}

export function playTurn(game) {
  if (game.phase === 'reveal') {
    reveal(game);
    return;
  }
  draw(game);
  place(game);
}
