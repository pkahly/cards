/** Computer player shared by the games of swapping cards in a grid. */
import { drawStock, flipCard, releaseDrawn, swapDrawn, takeDiscard } from './grid.js';

export const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

/** Returns the position with the highest gain, skipping those where `allowed` is false. */
export const bestMove = (grid, allowed, gainOf) => grid
  .map((slot, index) => ({ index, gain: allowed(slot) ? gainOf(index) : -Infinity }))
  .reduce((best, move) => (move.gain > best.gain ? move : best));

/**
 * Makes a player from its choices, each given its grid and a view of the round:
 * the `rival` grid, and whether this is the `lastTurn`.
 * - `chooseDraw(grid, discardTop, view)`: 'discard' or 'stock'
 * - `choosePlacement(grid, card, view)`: the position to replace, or null to discard a stock card
 * - `chooseFlip(grid, view)`: the position to turn over after discarding
 */
export function makePlayer({ chooseDraw, choosePlacement, chooseFlip }) {
  const viewOf = (game) => ({ rival: game.grids[1 - game.turn], lastTurn: game.closer !== null });

  function draw(game) {
    const choice = chooseDraw(game.grids[game.turn], game.discard.at(-1), viewOf(game));
    if (choice === 'discard') takeDiscard(game);
    else drawStock(game);
  }

  /** Swaps in the drawn card, or discards it and turns one over. Returns the changed position. */
  function place(game) {
    const grid = game.grids[game.turn];
    const view = viewOf(game);
    const index = choosePlacement(grid, game.drawn.card, view);
    if (index !== null) {
      swapDrawn(game, index);
      return index;
    }
    releaseDrawn(game);
    const flipped = chooseFlip(grid, view);
    flipCard(game, flipped);
    return flipped;
  }

  return { draw, place };
}
