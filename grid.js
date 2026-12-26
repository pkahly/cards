/**
 * Rules shared by the two-player games of swapping cards in a grid. A game's `rules` have:
 * - `columns` and `size`: the grid's shape, whose cards are listed row by row
 * - `makeDeck()`, `rankOf(card)` and `cardValue(card)`
 * - `begin(game)`: prepares a dealt round, setting the `turn` and `phase`
 * - `isLastRound(game)`
 * - `scoreRound(game)`: optional, each player's score when it is not just the grid's
 * - `discardCleared`: optional, whether cleared cards go to the discard pile
 */
import { shuffle } from './deck.js';

/** Sums column scores; `scoreColumn` receives the column's slots from top to bottom. */
export function sumColumns(grid, columns, scoreColumn) {
  let total = 0;
  for (let i = 0; i < columns; i++) total += scoreColumn(columnAt(grid, columns, i));
  return total;
}

function columnAt(grid, columns, i) {
  const column = [];
  for (let index = i; index < grid.length; index += columns) column.push(grid[index]);
  return column;
}

/** Whether a column is all face up and of one rank. */
export const isMatch = (column, { rankOf }) =>
  column.every(({ card, up }) => up && rankOf(card) === rankOf(column[0].card));

/** Scores the face-up cards. */
export const scoreGrid = (grid, rules) => sumColumns(grid, rules.columns, (column) => (isMatch(column, rules)
  ? 0
  : column.reduce((sum, { card, up }) => sum + (up ? rules.cardValue(card) : 0), 0)));

/** Clears face-up matching columns. Cleared slots keep their cards but are out of play. */
function clearMatches({ discard, rules }, grid) {
  for (let i = 0; i < rules.columns; i++) {
    const column = columnAt(grid, rules.columns, i);
    if (column[0].cleared || !isMatch(column, rules)) continue;
    for (const slot of column) {
      slot.cleared = true;
      if (rules.discardCleared) discard.push(slot.card);
    }
  }
}

export const allUp = (grid) => grid.every((slot) => slot.up);

export function assertPhase(game, phase) {
  if (game.phase !== phase) throw new Error(`Expected phase ${phase}, but it is ${game.phase}`);
}

function assertSlot({ rules }, index) {
  if (!Number.isInteger(index) || index < 0 || index >= rules.size) throw new Error(`Invalid position ${index}`);
}

/** Turns over a face-down card of the player whose turn it is. */
export function turnOver(game, index) {
  assertSlot(game, index);
  const slot = game.grids[game.turn][index];
  if (slot.up) throw new Error(`Position ${index} is already face up`);
  slot.up = true;
}

function deal(game) {
  const { begin, makeDeck, size } = game.rules;
  const deck = shuffle(makeDeck(), game.rng);
  game.grids = [0, 1].map(() => deck.splice(0, size).map((card) => ({ card, up: false })));
  game.discard = [deck.pop()];
  game.stock = deck;
  game.drawn = null;
  begin(game);
  game.closer = null;
}

/** Deals the first round. `options` become part of the game. */
export function startGame(rules, options) {
  const game = { ...options, rules, round: 1, turns: 0, totals: [0, 0], history: [], closer: null };
  deal(game);
  return game;
}

/** Whether leaving would lose progress. */
export const isActive = (game) => game.turns > 0 && game.phase !== 'gameOver';

export function drawStock(game) {
  assertPhase(game, 'draw');
  if (game.stock.length === 0) game.stock = shuffle(game.discard.splice(0, game.discard.length - 1), game.rng);
  game.drawn = { card: game.stock.pop(), from: 'stock' };
  game.phase = 'place';
}

export function takeDiscard(game) {
  assertPhase(game, 'draw');
  game.drawn = { card: game.discard.pop(), from: 'discard' };
  game.phase = 'place';
}

export function swapDrawn(game, index) {
  assertPhase(game, 'place');
  assertSlot(game, index);
  const grid = game.grids[game.turn];
  if (grid[index].cleared) throw new Error(`Position ${index} is cleared`);
  game.discard.push(grid[index].card);
  grid[index] = { card: game.drawn.card, up: true };
  endTurn(game);
}

/** Discards a stock card, after which a card must be flipped, or puts back a taken discard. */
export function releaseDrawn(game) {
  assertPhase(game, 'place');
  const { card, from } = game.drawn;
  game.discard.push(card);
  game.drawn = null;
  game.phase = from === 'stock' ? 'flip' : 'draw';
}

/** Turns over a face-down card, ending the turn. */
export function flipCard(game, index) {
  assertPhase(game, 'flip');
  turnOver(game, index);
  endTurn(game);
}

function endTurn(game) {
  const grid = game.grids[game.turn];
  clearMatches(game, grid);
  game.turns++;
  game.drawn = null;
  if (game.closer === null && allUp(grid)) game.closer = game.turn;
  game.turn = 1 - game.turn;
  if (game.turn === game.closer) finishRound(game);
  else game.phase = 'draw';
}

function finishRound(game) {
  const { rules, grids } = game;
  for (const slot of grids.flat()) slot.up = true;
  for (const grid of grids) clearMatches(game, grid);
  const scores = rules.scoreRound?.(game) ?? grids.map((grid) => scoreGrid(grid, rules));
  game.history.push(scores);
  game.totals = game.totals.map((total, player) => total + scores[player]);
  game.phase = rules.isLastRound(game) ? 'gameOver' : 'roundOver';
}

export function nextRound(game) {
  assertPhase(game, 'roundOver');
  game.round++;
  deal(game);
}
