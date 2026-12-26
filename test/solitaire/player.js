import { COLUMNS, canMove, createGame, draw, isWon, move, SUITS } from '../../solitaire/src/game.js';
import { seededRng } from '../../deck.js';

/** Finds a useful move: to a foundation, turning over a card, or from the waste. */
function findMove(game) {
  const { piles } = game;
  const tops = ['waste', ...COLUMNS].filter((pile) => piles[pile].length > 0)
    .map((pile) => ({ pile, index: piles[pile].length - 1 }));
  for (const from of tops) for (const to of SUITS) if (canMove(game, from, to)) return { from, to };
  const runs = COLUMNS.map((pile) => ({ pile, index: piles[pile].findIndex(({ up }) => up) }))
    .filter(({ index }) => index > 0);
  for (const from of [...runs, ...tops.filter(({ pile }) => pile === 'waste')]) {
    for (const to of COLUMNS) if (canMove(game, from, to)) return { from, to };
  }
  return null;
}

/** Plays a simple strategy. Returns the game and its actions, where a null action draws. */
export function play(seed, { drawCount = 1, until = isWon } = {}) {
  const game = createGame({ drawCount, rng: seededRng(seed) });
  const actions = [];
  let idle = 0;
  while (!until(game) && idle < 60) {
    const action = findMove(game);
    if (action) move(game, action.from, action.to);
    else draw(game);
    idle = action ? 0 : idle + 1;
    actions.push(action);
  }
  return { game, actions, done: until(game) };
}

/** Returns the first seeded game that the strategy completes. */
export function findPlay(options) {
  for (let seed = 1; seed < 1000; seed++) {
    const result = play(seed, options);
    if (result.done) return { seed, ...result };
  }
  throw new Error('No seed works');
}
