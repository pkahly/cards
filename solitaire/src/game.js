import { makeDeck, shuffle, SUITS } from '../../deck.js';
import { fitsFoundation, isNextDown, isWon, moveCards, moveHome, startMove } from '../../patience.js';

export { SUITS };
export { isActive, isWon, undo } from '../../patience.js';
export const COLUMNS = [0, 1, 2, 3, 4, 5, 6];

const isColumn = (pile) => COLUMNS.includes(pile);

/**
 * Deals a game of Klondike. `piles` holds the stock, the waste, a foundation for
 * each suit and the numbered columns, each a list of `{ card, up }` ending with the top card.
 */
export function createGame({ drawCount = 1, rng = Math.random } = {}) {
  const deck = shuffle(makeDeck(), rng);
  const piles = { stock: [], waste: [] };
  for (const suit of SUITS) piles[suit] = [];
  for (const column of COLUMNS) {
    piles[column] = deck.splice(0, column + 1).map((card, i) => ({ card, up: i === column }));
  }
  piles.stock = deck.map((card) => ({ card, up: false }));
  return { drawCount, piles, moves: 0, past: [] };
}

export const canDraw = ({ piles }) => piles.stock.length + piles.waste.length > 0;

/** Turns over the next stock cards, or turns the waste back into the stock when it is empty. */
export function draw(game) {
  if (!canDraw(game)) return;
  startMove(game);
  const { stock, waste } = game.piles;
  const [from, to, count] = stock.length > 0 ? [stock, waste, game.drawCount] : [waste, stock, waste.length];
  for (const { card, up } of from.splice(-count).reverse()) to.push({ card, up: !up });
}

/** Whether the card at `index` can be picked up, with any cards on top of it. */
export function isMovable({ piles }, { pile, index }) {
  const slot = piles[pile][index];
  return Boolean(slot?.up) && (isColumn(pile) || index === piles[pile].length - 1);
}

export function canMove(game, from, to) {
  if (from.pile === to || !isMovable(game, from)) return false;
  if (SUITS.includes(to)) return fitsFoundation(game, from, to);
  if (!isColumn(to)) return false;
  const slot = game.piles[from.pile][from.index];
  const target = game.piles[to];
  return target.length === 0 ? slot.card[0] === 'K' : isNextDown(slot, target.at(-1));
}

export function move(game, from, to) {
  if (!canMove(game, from, to)) throw new Error(`Illegal move from ${from.pile} to ${to}`);
  moveCards(game, from, to);
}

/**
 * Whether `finishStep` is sure to win: every column card is face up, and every
 * other card can be reached, which drawing three does not guarantee.
 */
export const canFinish = (game) => !isWon(game)
  && COLUMNS.every((column) => game.piles[column].every(({ up }) => up))
  && (game.drawCount === 1 || !canDraw(game));

/** Moves one card to its foundation, or draws if none can go. */
export function finishStep(game) {
  if (!moveHome(game, ['waste', ...COLUMNS])) draw(game);
}
