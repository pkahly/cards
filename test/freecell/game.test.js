import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeck, seededRng } from '../../deck.js';
import {
  canFinish, canMove, CELLS, COLUMNS, createGame, finishStep, isActive, isMovable, isWon, move, SUITS, undo,
} from '../../freecell/src/game.js';
import { allCards, names, setPiles, suitRun } from '../piles.js';
import { findPlay } from './player.js';

const setUp = (piles) => setPiles(createGame(), piles);
const [A, B, C, D] = CELLS;

test('deals every card face up, with seven in the first four columns and six in the rest', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.deepEqual(COLUMNS.map((column) => game.piles[column].length), [7, 7, 7, 7, 6, 6, 6, 6]);
  assert.ok(COLUMNS.every((column) => game.piles[column].every(({ up }) => up)));
  assert.equal(CELLS.length, 4);
  for (const pile of [...CELLS, ...SUITS]) assert.deepEqual(game.piles[pile], []);
  assert.deepEqual(allCards(game), makeDeck().sort());
});

test('columns build down in alternating colors', () => {
  const game = setUp({ 0: '8S', 1: '7H', 2: '7C', 3: '6H', 4: '9H' });
  const from = (pile) => ({ pile, index: 0 });
  assert.equal(canMove(game, from(1), 0), true);
  assert.equal(canMove(game, from(2), 0), false, 'same color');
  assert.equal(canMove(game, from(3), 0), false, 'skips a rank');
  assert.equal(canMove(game, from(4), 0), false, 'builds up');
  assert.equal(canMove(game, from(0), 0), false, 'same pile');
});

test('any card fills an empty column', () => {
  const game = setUp({ 1: 'KH 5S', [A]: '2D' });
  assert.equal(canMove(game, { pile: 1, index: 1 }, 0), true);
  assert.equal(canMove(game, { pile: A, index: 0 }, 0), true);
});

test('a cell holds one card, which can return to a column or go to its foundation', () => {
  const game = setUp({ 0: '9C 3S', 1: '4H 3C', 2: '4D', S: 'AS 2S' });
  assert.equal(canMove(game, { pile: 1, index: 0 }, A), false, 'covered card');
  move(game, { pile: 0, index: 1 }, A);
  assert.equal(names(game, A), '3S');
  assert.equal(canMove(game, { pile: 1, index: 1 }, A), false, 'occupied');
  assert.equal(canMove(game, { pile: 1, index: 1 }, B), true);
  assert.equal(canMove(game, { pile: A, index: 0 }, 2), true);
  assert.equal(canMove(game, { pile: A, index: 0 }, B), true);
  assert.equal(canMove(game, { pile: A, index: 0 }, 'S'), true);
});

test('a run of cards cannot go to a cell or foundation', () => {
  const game = setUp({ 0: '2H AS' });
  assert.equal(canMove(game, { pile: 0, index: 0 }, A), false);
  assert.equal(canMove(game, { pile: 0, index: 0 }, 'H'), false);
  assert.equal(canMove(game, { pile: 0, index: 1 }, 'S'), true);
});

test('only cards in sequence to the end of a column move together', () => {
  const game = setUp({ 0: '2C 9S 8H 7S', H: 'AH 2H' });
  const movable = (pile, index) => isMovable(game, { pile, index });
  assert.deepEqual([0, 1, 2, 3].map((index) => movable(0, index)), [false, true, true, true]);
  assert.deepEqual([movable('H', 0), movable('H', 1)], [false, true]);
  assert.deepEqual([movable(1, 0), movable(0, -1), movable(A, 0)], [false, false, false]);
});

test('free cells and empty columns limit how many cards move together', () => {
  const run = '8H 7S 6H 5S 4H 3S 2H AS';
  /** Returns the longest part of the run that can move, to a card that fits it or to an empty column. */
  const longest = ({ cells, empty, toEmpty = false }) => {
    const filled = COLUMNS.slice(2, toEmpty ? 7 - empty : 8 - empty);
    const piles = { 1: run, ...Object.fromEntries(filled.map((column) => [column, 'KC'])) };
    for (const cell of CELLS.slice(cells)) piles[cell] = 'KD';
    return [8, 7, 6, 5, 4, 3, 2, 1].find((length) => {
      const index = 8 - length;
      const game = setUp({ ...piles, 0: `${9 - index}${index % 2 ? 'D' : 'C'}` });
      return canMove(game, { pile: 1, index }, toEmpty ? 7 : 0);
    });
  };
  assert.equal(longest({ cells: 0, empty: 0 }), 1);
  assert.equal(longest({ cells: 2, empty: 0 }), 3);
  assert.equal(longest({ cells: 4, empty: 0 }), 5);
  assert.equal(longest({ cells: 0, empty: 1 }), 2);
  assert.equal(longest({ cells: 1, empty: 2 }), 8);
  assert.equal(longest({ cells: 2, empty: 0, toEmpty: true }), 3, 'the target itself does not help');
  assert.equal(longest({ cells: 2, empty: 1, toEmpty: true }), 6);
});

test('moving a run keeps its order and counts as one move', () => {
  const game = setUp({ 0: '9S', 1: '2C 8H 7S 6D' });
  move(game, { pile: 1, index: 1 }, 0);
  assert.equal(names(game, 0), '9S 8H 7S 6D');
  assert.equal(names(game, 1), '2C');
  assert.equal(game.moves, 1);
});

test('an illegal move throws and changes nothing', () => {
  const game = setUp({ 0: '8S', 1: '7C' });
  const before = structuredClone(game);
  assert.throws(() => move(game, { pile: 1, index: 0 }, 0), /Illegal/);
  assert.deepEqual(game, before);
});

test('finishing needs every column free of cards that cover lower ones', () => {
  assert.equal(canFinish(setUp({ 0: 'KS QH 3C', 1: '5D 5S', [D]: 'KD' })), true);
  assert.equal(canFinish(setUp({ 0: 'KS 3C QH' })), false);
  assert.equal(canFinish(setUp(Object.fromEntries(SUITS.map((s) => [s, suitRun(s)])))), false, 'already won');
});

test('finishing always wins', () => {
  const { game } = findPlay({ until: canFinish });
  for (let step = 0; !isWon(game); step++) {
    assert.ok(step < 52);
    finishStep(game);
  }
  assert.deepEqual(allCards(game), makeDeck().sort());
});

test('undo steps back from a win to the deal', () => {
  const { game, actions, seed } = findPlay();
  assert.equal(isWon(game), true);
  assert.equal(isActive(game), false);
  for (const _ of actions) assert.equal(undo(game), true);
  assert.equal(undo(game), false);
  assert.deepEqual(game.piles, createGame({ rng: seededRng(seed) }).piles);
  assert.equal(isActive(game), false);
});
