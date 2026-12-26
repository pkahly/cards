import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cardName, cardValue, createGame, drawStock, flipCard, isActive, makeDeck, nextRound,
  releaseDrawn, revealCard, scoreGrid, swapDrawn, takeDiscard,
} from '../../skyjo/src/game.js';
import { seededRng } from '../../deck.js';

const ALL = Array.from({ length: 12 }, (_, i) => i);
/** Makes a grid from its three rows of four. */
const grid = (cards, up = ALL) => cards.trim().split(/\s+/).map((card, i) => ({ card, up: up.includes(i) }));

const LOW = '0 1 2 3  1 2 3 4  2 3 4 5'; // 30
const HIGH = '5 6 7 8  6 7 8 9  7 8 9 10'; // 90

/** Starts a game with both players' first two cards turned over. */
function ready(options = {}) {
  const g = createGame({ rng: seededRng(1), ...options });
  for (const index of [0, 1, 0, 1]) revealCard(g, index);
  g.turn = 0;
  return g;
}

function swapIn(g, card, index) {
  drawStock(g);
  g.drawn.card = card;
  swapDrawn(g, index);
}

function discardAndFlip(g, card, index) {
  drawStock(g);
  g.drawn.card = card;
  releaseDrawn(g);
  flipCard(g, index);
}

/** Player 0 turns over the last card, then player 1 takes the last turn. */
function closeRound(g, closer, rival) {
  g.turn = 0;
  g.grids = [grid(closer, ALL.slice(0, 11)), grid(rival)];
  g.grids[1][11].up = false;
  discardAndFlip(g, '12', 11);
  discardAndFlip(g, '12', 11);
}

test('deck has 150 cards: five -2s, ten -1s, fifteen 0s and ten of each from 1 to 12', () => {
  const counts = {};
  for (const card of makeDeck()) counts[card] = (counts[card] ?? 0) + 1;
  const expected = { '-2': 5, '-1': 10, 0: 15 };
  for (let i = 1; i <= 12; i++) expected[i] = 10;
  assert.deepEqual(counts, expected);
  assert.equal(makeDeck().length, 150);
});

test('cards have values and spoken names', () => {
  assert.deepEqual(['-2', '0', '12'].map(cardValue), [-2, 0, 12]);
  assert.deepEqual(['-2', '0', '12'].map(cardName), ['minus 2', '0', '12']);
});

test('deal gives twelve face-down cards each', () => {
  const g = createGame({ rng: seededRng(1) });
  for (const cards of g.grids) assert.deepEqual(cards.map(({ up }) => up), ALL.map(() => false));
  assert.equal(g.stock.length, 125);
  assert.equal(g.discard.length, 1);
  assert.equal(g.phase, 'reveal');
});

test('each player turns over two cards before play', () => {
  const g = createGame({ rng: seededRng(1) });
  assert.throws(() => drawStock(g));
  revealCard(g, 3);
  assert.throws(() => revealCard(g, 3), 'already face up');
  assert.throws(() => revealCard(g, 12), 'invalid position');
  assert.equal(g.turn, 0);
  revealCard(g, 7);
  assert.equal(g.turn, 1);
  revealCard(g, 0);
  assert.equal(g.phase, 'reveal');
  revealCard(g, 1);
  assert.equal(g.phase, 'draw');
  assert.throws(() => revealCard(g, 2));
  assert.deepEqual(g.grids.map((cards) => cards.flatMap(({ up }, i) => (up ? [i] : []))), [[3, 7], [0, 1]]);
});

test('the highest two cards start the first round, and the player on a tie', () => {
  for (const [mine, theirs, starter] of [['9', '3', 0], ['3', '9', 1], ['5', '5', 0]]) {
    const g = createGame({ rng: seededRng(1) });
    g.grids = [mine, theirs].map((card) => ALL.map(() => ({ card, up: false })));
    for (const index of [0, 1, 0, 1]) revealCard(g, index);
    assert.equal(g.turn, starter);
  }
});

test('whoever ended a round starts the next', () => {
  const g = ready();
  closeRound(g, LOW, HIGH);
  nextRound(g);
  assert.equal(g.phase, 'reveal');
  g.grids = ['1', '12'].map((card) => ALL.map(() => ({ card, up: false })));
  for (const index of [0, 1, 0, 1]) revealCard(g, index);
  assert.equal(g.turn, 0);
});

test('three equal face-up cards in a column are cleared onto the replaced card', () => {
  const g = ready();
  g.grids[0] = grid('9 1 2 3  9 4 5 6  8 1 2 3', [0, 4]);
  swapIn(g, '9', 8);
  assert.deepEqual(g.grids[0].flatMap(({ cleared }, i) => (cleared ? [i] : [])), [0, 4, 8]);
  assert.deepEqual(g.discard.slice(-4), ['8', '9', '9', '9']);
  assert.equal(scoreGrid(g.grids[0]), 0);
  swapIn(g, '1', 5);
  drawStock(g);
  assert.throws(() => swapDrawn(g, 0), 'cleared');
});

test('turning over a third equal card clears the column', () => {
  const g = ready();
  g.grids[0] = grid('9 1 2 3  9 4 5 6  9 1 2 3', [0, 4]);
  discardAndFlip(g, '7', 8);
  assert.equal(g.grids[0][8].cleared, true);
  assert.deepEqual(g.discard.slice(-4), ['7', '9', '9', '9']);
});

test('equal cards in a row, or two in a column, are not cleared', () => {
  assert.equal(scoreGrid(grid('9 9 9 9  9 1 1 1  0 2 2 2')), 54);
  assert.equal(scoreGrid(grid('-2 0 0 1  -1 2 3 4  5 6 7 8', [0, 4, 8])), 2);
});

test('a taken discard can be put back but not exchanged for turning over a card', () => {
  const g = ready();
  takeDiscard(g);
  releaseDrawn(g);
  assert.equal(g.phase, 'draw');
  assert.throws(() => flipCard(g, 5));
});

test('ending a round with the strictly lowest score keeps it', () => {
  const g = ready();
  closeRound(g, LOW, HIGH);
  assert.equal(g.phase, 'roundOver');
  assert.deepEqual(g.history, [[30, 90]]);
  assert.equal(g.doubled, false);
});

test('ending a round without the lowest score doubles it, also on a tie', () => {
  for (const [closer, rival, scores] of [[HIGH, LOW, [180, 30]], [LOW, LOW, [60, 30]]]) {
    const g = ready();
    closeRound(g, closer, rival);
    assert.deepEqual(g.history, [scores]);
    assert.equal(g.doubled, true);
  }
});

test('a score of zero or less is not doubled', () => {
  const g = ready();
  closeRound(g, '-1 -1 0 0  0 0 -1 1  0 0 0 0', '-2 -2 0 0  0 0 -1 1  0 0 0 0');
  assert.deepEqual(g.history, [[-2, -4]]);
  assert.equal(g.doubled, false);
});

test('columns completed by the final reveal are cleared before scoring', () => {
  const g = ready();
  closeRound(g, LOW, '5 6 7 9  6 7 8 9  7 8 9 9');
  assert.deepEqual(g.history, [[30, 63]]);
});

test('the game ends when a total reaches 100', () => {
  const g = ready();
  g.totals = [0, 9];
  closeRound(g, LOW, HIGH);
  assert.equal(g.phase, 'roundOver');
  const over = ready();
  over.totals = [0, 10];
  closeRound(over, LOW, HIGH);
  assert.equal(over.phase, 'gameOver');
  assert.equal(isActive(over), false);
  assert.throws(() => nextRound(over));
});

test('a game is active from the end of the first turn', () => {
  const g = ready();
  assert.equal(isActive(g), false);
  swapIn(g, '3', 0);
  assert.equal(isActive(g), true);
});
