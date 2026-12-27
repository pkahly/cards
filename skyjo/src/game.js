import * as grid from '../../grid.js';

export { drawStock, flipCard, isActive, nextRound, releaseDrawn, swapDrawn, takeDiscard } from '../../grid.js';

const TARGET = 100;
const REVEALED = 2;

/** Cards are named by their number. Returns how many of a card the deck has. */
const countOf = (value) => ({ '-2': 5, 0: 15 }[value] ?? 10);

export const CARDS = Array.from({ length: 15 }, (_, i) => String(i - 2));
export const makeDeck = () => CARDS.flatMap((card) => Array(countOf(card)).fill(card));
export const cardValue = Number;
export const cardName = (card) => card.replace('-', 'minus ');

export const rules = {
  columns: 4,
  size: 12,
  makeDeck,
  cardValue,
  rankOf: (card) => card,
  discardCleared: true,
  begin(game) {
    game.starter = game.closer;
    game.doubled = false;
    game.dealtAt = game.turns;
    game.turn = 0;
    game.phase = 'reveal';
  },
  /** Doubles a positive score of the player who ended the round, unless it is the lowest. */
  scoreRound(game) {
    const scores = game.grids.map(scoreGrid);
    const own = scores[game.closer];
    game.doubled = own > 0 && own >= scores[1 - game.closer];
    if (game.doubled) scores[game.closer] *= 2;
    return scores;
  },
  isLastRound: ({ totals }) => Math.max(...totals) >= TARGET,
};

export const scoreGrid = (cards) => grid.scoreGrid(cards, rules);

export const createGame = ({ rng = Math.random } = {}) => grid.startGame(rules, { rng });

/**
 * Turns over one of a player's first two cards. Then whoever ended the last round starts,
 * or in the first round the player with the highest cards.
 */
export function revealCard(game, index) {
  grid.assertPhase(game, 'reveal');
  grid.turnOver(game, index);
  if (game.grids[game.turn].filter(({ up }) => up).length < REVEALED) return;
  if (game.turn === 0) {
    game.turn = 1;
    return;
  }
  const [first, second] = game.grids.map(scoreGrid);
  game.turn = game.starter ?? (second > first ? 1 : 0);
  game.phase = 'draw';
}
