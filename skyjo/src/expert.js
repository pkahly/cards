/**
 * Strong computer player. It compares its best moves by playing out the round many times,
 * each time dealing the cards that it cannot see at random.
 */
import { drawStock, flipCard, releaseDrawn, swapDrawn, takeDiscard } from '../../grid.js';
import { shuffle } from '../../deck.js';
import { UNKNOWN_VALUE } from './ai.js';
import { CARDS, cardValue, makeDeck, rules } from './game.js';

export { reveal } from './ai.js';

/** Rounds to play out for each decision. */
const PLAYOUTS = 2400;
const BATCHES = 5;
/** Standard errors behind the best move at which a move is dropped. */
const DROP_AT = 1.5;
/** Swaps compared for each decision. */
const SWAPS = 3;
/** Turns that a round is played out before it ends as soon as possible. */
const LOOKAHEAD = 24;
/** Turns in a round after which this player ends it as soon as possible, so that nobody waits forever. */
const LONG_ROUND = 60;

/** Share of a pair's value expected to be saved by completing its column. */
const PAIR_WORTH = 0.8;
/** Points that a swap must save to take the discard, or to keep a stock card. */
const TAKE_GAIN = 3;
const KEEP_GAIN = 0.5;
/** Points the rival is expected to save before the round ends. */
const RIVAL_SAVING = 7;
/** Worth of ending a round while ahead. */
const CLOSING_BONUS = 3;

const VALUES = Object.fromEntries(CARDS.map((card) => [card, cardValue(card)]));
const slotValue = ({ card, up }) => (up ? VALUES[card] : UNKNOWN_VALUE);
const isDown = ({ up }) => !up;
const isUp = ({ up }) => up;

/** Whether to stop waiting for a better time to end the round. `endAfter` is set in played-out rounds. */
const isLong = ({ turns, dealtAt, endAfter = Infinity }) => turns > Math.min(endAfter, dealtAt + LONG_ROUND);

const estimate = (grid) => grid.reduce((sum, slot) => sum + (slot.cleared ? 0 : slotValue(slot)), 0);

/** Points saved by swapping `card` in at `index`. A pair is worth nothing extra on the last turn. */
function swapGain(grid, index, card, lastTurn) {
  const slot = grid[index];
  const pairWorth = lastTurn ? 0 : PAIR_WORTH;
  let matches = 0;
  let breaksPair = false;
  for (let i = index % rules.columns; i < grid.length; i += rules.columns) {
    if (i === index || !grid[i].up) continue;
    if (grid[i].card === card) matches++;
    if (slot.up && grid[i].card === slot.card) breaksPair = true;
  }
  const value = VALUES[card];
  let gain = slotValue(slot) - value;
  if (matches === 2) gain += 3 * value;
  else if (matches === 1) gain += pairWorth * Math.max(0, value);
  if (breaksPair) gain -= pairWorth * Math.max(0, VALUES[slot.card]);
  return gain;
}

/** This runs in every played-out turn, so it avoids allocating. */
function bestSwap(grid, card, lastTurn, allowed) {
  /** @type {{ index: number | null, gain: number }} */
  let best = { index: null, gain: -Infinity };
  for (let index = 0; index < grid.length; index++) {
    if (grid[index].cleared || (allowed && !allowed(grid[index]))) continue;
    const gain = swapGain(grid, index, card, lastTurn);
    if (gain > best.gain) best = { index, gain };
  }
  return best;
}

/** The best use of a card when one card is face down. A null `index` means turning it over. */
function chooseAtEnd(game, grid, rival, card) {
  const now = estimate(grid);
  const goal = estimate(rival) - RIVAL_SAVING;
  const gainOfEnding = (score) => now + (score < goal ? CLOSING_BONUS - score : -Math.max(score, 2 * score));
  const last = bestSwap(grid, card, true, isDown);
  const options = [{ index: last.index, gain: gainOfEnding(now - last.gain) }, { index: null, gain: gainOfEnding(now) }];
  if (!isLong(game)) options.push(bestSwap(grid, card, false, isUp));
  return options.reduce((best, option) => (option.gain > best.gain ? option : best));
}

/** Quick choice for a card: the position to replace, or null to turn a card over, and the points saved. */
function quickChoice(game, card) {
  const grid = game.grids[game.turn];
  const lastTurn = game.closer !== null;
  if (!lastTurn && grid.filter(isDown).length === 1) {
    return chooseAtEnd(game, grid, game.grids[1 - game.turn], card);
  }
  const best = bestSwap(grid, card, lastTurn);
  return best.gain > KEEP_GAIN || !grid.some(isDown) ? best : { ...best, index: null };
}

const swapAt = (index) => (game) => swapDrawn(game, index);
const flipAt = (index) => (game) => {
  releaseDrawn(game);
  flipCard(game, index);
};
const takeFor = (index) => (game) => {
  takeDiscard(game);
  swapDrawn(game, index);
};

function quickStockTurn(game) {
  drawStock(game);
  const { index } = quickChoice(game, game.drawn.card);
  if (index === null) flipAt(game.grids[game.turn].findIndex(isDown))(game);
  else swapDrawn(game, index);
}

/** The position for the discard, or null to draw from the stock. */
function quickTake(game) {
  const { index, gain } = quickChoice(game, game.discard.at(-1));
  return gain >= TAKE_GAIN ? index : null;
}

function quickTurn(game) {
  const index = quickTake(game);
  if (index === null) quickStockTurn(game);
  else takeFor(index)(game);
}

/** Copies the game, dealing the cards that the player to move cannot see at random. */
function imagine(game) {
  const seen = {};
  const see = (card) => { seen[card] = (seen[card] ?? 0) + 1; };
  // Cleared cards are in the piles.
  for (const { card, up, cleared } of game.grids.flat()) if (up && !cleared) see(card);
  game.discard.forEach(see);
  if (game.drawn) see(game.drawn.card);
  const stock = shuffle(makeDeck().filter((card) => !(seen[card]-- > 0)), game.rng);
  const grids = game.grids.map((grid) => grid.map((slot) => (slot.up ? slot : { card: stock.pop(), up: false })));
  return { ...game, grids, stock, endAfter: game.turns + LOOKAHEAD };
}

/** Plays out the round after `move`. Returns the lead over the rival in points. */
function playOut(imagined, move) {
  const game = {
    ...imagined,
    grids: imagined.grids.map((grid) => grid.map((slot) => ({ ...slot }))),
    discard: [...imagined.discard],
    stock: [...imagined.stock],
    history: [],
  };
  const player = game.turn;
  move(game);
  while (game.phase === 'draw') quickTurn(game);
  const [scores] = game.history;
  return scores[1 - player] - scores[player];
}

/**
 * Returns the default move, or another that does clearly better in the same imagined rounds.
 * @param {any} game
 * @param {((game: any) => void)[]} moves The default move, then the others.
 */
function compare(game, [standard, ...others]) {
  if (isLong(game)) return standard;
  let rivals = others.map((move) => ({ move, sum: 0, squares: 0, mean: 0, error: 0 }));
  let rounds = 0;
  for (let batch = 0; batch < BATCHES && rivals.length > 0; batch++) {
    const size = Math.ceil(PLAYOUTS / BATCHES / (rivals.length + 1));
    for (let i = 0; i < size; i++) {
      const imagined = imagine(game);
      const lead = playOut(imagined, standard);
      for (const rival of rivals) {
        const gain = playOut(imagined, rival.move) - lead;
        rival.sum += gain;
        rival.squares += gain ** 2;
      }
    }
    rounds += size;
    for (const rival of rivals) {
      rival.mean = rival.sum / rounds;
      rival.error = Math.sqrt((rival.squares / rounds - rival.mean ** 2) / rounds);
    }
    const best = Math.max(0, ...rivals.map(({ mean }) => mean));
    rivals = rivals.filter(({ mean, error }) => mean + DROP_AT * error > best);
  }
  const better = rivals.filter(({ mean, error }) => mean > error).sort((a, b) => b.mean - a.mean);
  return better[0]?.move ?? standard;
}

/** Lists the allowed positions, one for each column and face, since the others there are equivalent. */
function distinct(grid, allowed) {
  const positions = new Map();
  grid.forEach((slot, index) => {
    const key = `${index % rules.columns} ${slot.up ? slot.card : ''}`;
    if (allowed(slot) && !positions.has(key)) positions.set(key, index);
  });
  return [...positions.values()];
}

/** The most promising positions for a card, starting with `first` unless it is null. */
function promising(game, card, first) {
  const grid = game.grids[game.turn];
  const gains = new Map(distinct(grid, ({ cleared }) => !cleared)
    .map((index) => [index, swapGain(grid, index, card, game.closer !== null)]));
  const best = [...gains].sort(([, a], [, b]) => b - a).slice(0, SWAPS).map(([index]) => index);
  return first === null ? best : [...new Set([first, ...best])];
}

export function draw(game) {
  const first = quickTake(game);
  const takes = promising(game, game.discard.at(-1), first).map(takeFor);
  const moves = first === null ? [quickStockTurn, ...takes] : [takes[0], quickStockTurn, ...takes.slice(1)];
  if (compare(game, moves) === quickStockTurn) drawStock(game);
  else takeDiscard(game);
}

/** Swaps in the drawn card, or discards it and turns one over. Returns the changed position. */
export function place(game) {
  const grid = game.grids[game.turn];
  const { card, from } = game.drawn;
  const { index: first } = quickChoice(game, card);
  const option = (makeMove) => (index) => ({ index, move: makeMove(index) });
  const swaps = promising(game, card, first).map(option(swapAt));
  const flips = from === 'stock' ? distinct(grid, isDown).map(option(flipAt)) : [];
  const options = first === null ? [...flips, ...swaps] : [...swaps, ...flips];
  const moves = options.map(({ move }) => move);
  const chosen = compare(game, moves);
  chosen(game);
  return options[moves.indexOf(chosen)].index;
}
