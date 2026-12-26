import { canMove, CELLS, COLUMNS, createGame, isMovable, isWon, move, SUITS } from '../../freecell/src/game.js';
import { RANKS, seededRng } from '../../deck.js';

const MAX_POSITIONS = 1500;

const rankOf = ({ card }) => RANKS.indexOf(card[0]);

/** Estimates the distance to a win: cards not yet home, covered lower cards and used cells. */
function cost({ piles }) {
  const home = SUITS.reduce((sum, suit) => sum + piles[suit].length, 0);
  const covering = COLUMNS.reduce((sum, column) => sum + piles[column].filter((slot, i) => (
    piles[column].slice(0, i).some((below) => rankOf(below) < rankOf(slot)))).length, 0);
  return 2 * (52 - home) + 2 * covering + CELLS.filter((cell) => piles[cell].length > 0).length;
}

/** Positions that differ only in the order of cells or columns are the same. */
const keyOf = ({ piles }) => [CELLS, COLUMNS]
  .map((group) => group.map((pile) => piles[pile].map(({ card }) => card).join('')).sort().join()).join('|');

function movesOf(game) {
  const { piles } = game;
  const firstEmpty = (group) => group.find((pile) => piles[pile].length === 0);
  const targets = [...SUITS, ...COLUMNS.filter((column) => piles[column].length > 0), firstEmpty(COLUMNS), firstEmpty(CELLS)];
  return [...CELLS, ...COLUMNS].flatMap((pile) => piles[pile].flatMap((_, index) => {
    const from = { pile, index };
    if (!isMovable(game, from)) return [];
    return targets.filter((to) => to !== undefined && canMove(game, from, to)).map((to) => ({ from, to }));
  }));
}

/** Searches the most promising positions first. Returns the winning actions, or null if it gives up. */
function solve(deal, until) {
  const open = [{ game: deal, cost: cost(deal), action: null, parent: null }];
  const seen = new Set([keyOf(deal)]);
  for (let visited = 0; open.length > 0 && visited < MAX_POSITIONS; visited++) {
    const best = open.reduce((least, node, i) => (node.cost < open[least].cost ? i : least), 0);
    const [node] = open.splice(best, 1);
    if (until(node.game)) {
      const actions = [];
      for (let step = node; step.action; step = step.parent) actions.unshift(step.action);
      return actions;
    }
    for (const action of movesOf(node.game)) {
      const game = { piles: structuredClone(node.game.piles), moves: 0, past: [] };
      move(game, action.from, action.to);
      const key = keyOf(game);
      if (seen.has(key)) continue;
      seen.add(key);
      open.push({ game, cost: cost(game), action, parent: node });
    }
  }
  return null;
}

/** Returns the first seeded game that the search completes, and its actions. */
export function findPlay({ until = isWon } = {}) {
  for (let seed = 1; seed < 100; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    const actions = solve(game, until);
    if (!actions) continue;
    for (const { from, to } of actions) move(game, from, to);
    return { seed, game, actions };
  }
  throw new Error('No seed works');
}
