import { makeDeck } from '../../deck.js';
import * as grid from '../../grid.js';

export { drawStock, flipCard, isActive, nextRound, releaseDrawn, swapDrawn, takeDiscard } from '../../grid.js';

const SPECIAL_VALUES = { A: 1, 2: -2, T: 10, J: 10, Q: 10, K: 0 };

/** @param {string} card */
export const cardValue = ([rank]) => SPECIAL_VALUES[rank] ?? Number(rank);

export const rules = {
  columns: 3,
  size: 6,
  makeDeck,
  cardValue,
  rankOf: ([rank]) => rank,
  /** Turns the top row face up. */
  begin(game) {
    for (const cards of game.grids) for (const slot of cards.slice(0, 3)) slot.up = true;
    game.turn = (game.round - 1) % 2;
    game.phase = 'draw';
  },
  isLastRound: ({ round, rounds }) => round === rounds,
};

export const scoreGrid = (cards) => grid.scoreGrid(cards, rules);

export const createGame = ({ rounds = 9, rng = Math.random } = {}) => grid.startGame(rules, { rounds, rng });
