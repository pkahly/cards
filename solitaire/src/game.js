import { makeDeck, RANKS, shuffle, SUITS } from '../../deck.js';

export { SUITS };
export const COLUMNS = [0, 1, 2, 3, 4, 5, 6];

const rankOf = ({ card }) => RANKS.indexOf(card[0]);
const isRed = ({ card }) => card[1] === 'H' || card[1] === 'D';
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

/** Saves the state for undo and counts a move. */
function startMove(game) {
  game.past.push({ piles: structuredClone(game.piles), moves: game.moves });
  game.moves++;
}

/** Returns to the state before the last move. Returns false if there is none. */
export function undo(game) {
  if (game.past.length === 0) return false;
  Object.assign(game, game.past.pop());
  return true;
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
  const source = game.piles[from.pile];
  const target = game.piles[to];
  const slot = source[from.index];
  if (SUITS.includes(to)) {
    return from.index === source.length - 1 && slot.card[1] === to && rankOf(slot) === target.length;
  }
  if (!isColumn(to)) return false;
  if (target.length === 0) return slot.card[0] === 'K';
  const top = target.at(-1);
  return isRed(slot) !== isRed(top) && rankOf(slot) === rankOf(top) - 1;
}

/** Moves a card and those on top of it, then turns over the card beneath. */
export function move(game, from, to) {
  if (!canMove(game, from, to)) throw new Error(`Illegal move from ${from.pile} to ${to}`);
  startMove(game);
  const source = game.piles[from.pile];
  game.piles[to].push(...source.splice(from.index));
  if (source.length > 0) source.at(-1).up = true;
}

export const isWon = ({ piles }) => SUITS.every((suit) => piles[suit].length === RANKS.length);

/** Whether leaving would lose progress. */
export const isActive = (game) => game.moves > 0 && !isWon(game);

/**
 * Whether `finishStep` is sure to win: every column card is face up, and every
 * other card can be reached, which drawing three does not guarantee.
 */
export const canFinish = (game) => !isWon(game)
  && COLUMNS.every((column) => game.piles[column].every(({ up }) => up))
  && (game.drawCount === 1 || !canDraw(game));

/** Moves one card to its foundation, or draws if none can go. */
export function finishStep(game) {
  for (const pile of ['waste', ...COLUMNS]) {
    const from = { pile, index: game.piles[pile].length - 1 };
    const to = SUITS.find((suit) => canMove(game, from, suit));
    if (to) return move(game, from, to);
  }
  draw(game);
}
