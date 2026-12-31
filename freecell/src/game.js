import { makeDeck, shuffle, SUITS } from '../../deck.js';
import { fitsFoundation, isNextDown, isWon, moveCards, moveHome, rankOf } from '../../patience.js';

export { SUITS };
export { isActive, isWon, undo } from '../../patience.js';
export const COLUMNS = [0, 1, 2, 3, 4, 5, 6, 7];
export const CELLS = ['cell1', 'cell2', 'cell3', 'cell4'];

const isColumn = (pile) => COLUMNS.includes(pile);

/** Deals a game of FreeCell. `piles` holds the cells, a foundation for each suit and the numbered columns. */
export function createGame({ rng = Math.random } = {}) {
  /** @type {Record<string, { card: string, up: boolean }[]>} */
  const piles = Object.fromEntries([...CELLS, ...SUITS, ...COLUMNS].map((pile) => [pile, []]));
  shuffle(makeDeck(), rng).forEach((card, i) => piles[i % COLUMNS.length].push({ card, up: true }));
  return { piles, moves: 0, past: [] };
}

/** Whether the card at `index` can be picked up, with any cards on top of it, which must be in sequence. */
export function isMovable({ piles }, { pile, index }) {
  const run = index < 0 ? [] : piles[pile].slice(index);
  return run.length > 0 && run.every((slot, i) => i === 0 || (isColumn(pile) && isNextDown(slot, run[i - 1])));
}

/** How many cards can reach the pile `to` one at a time, by way of the free cells and empty columns. */
function capacity({ piles }, to) {
  const countEmpty = (names) => names.filter((name) => name !== to && piles[name].length === 0).length;
  return (countEmpty(CELLS) + 1) * 2 ** countEmpty(COLUMNS);
}

export function canMove(game, from, to) {
  if (from.pile === to || !isMovable(game, from)) return false;
  if (SUITS.includes(to)) return fitsFoundation(game, from, to);
  const source = game.piles[from.pile];
  const target = game.piles[to];
  const count = source.length - from.index;
  if (!isColumn(to)) return count === 1 && target.length === 0;
  return count <= capacity(game, to) && (target.length === 0 || isNextDown(source[from.index], target.at(-1)));
}

export function move(game, from, to) {
  if (!canMove(game, from, to)) throw new Error(`Illegal move from ${from.pile} to ${to}`);
  moveCards(game, from, to);
}

/** Whether `finishStep` is sure to win: no card in a column covers a lower one. */
export const canFinish = (game) => !isWon(game) && COLUMNS.every((column) => (
  game.piles[column].every((slot, i, slots) => i === 0 || rankOf(slot) <= rankOf(slots[i - 1]))));

/** Moves one card to its foundation. */
export const finishStep = (game) => moveHome(game, [...CELLS, ...COLUMNS]);
