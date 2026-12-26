import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDeck, seededRng } from '../../deck.js';
import {
  canFinish, canMove, COLUMNS, createGame, draw, finishStep, isActive, isMovable, isWon, move, SUITS, undo,
} from '../../solitaire/src/game.js';
import { findPlay } from './player.js';

const cards = (text, up = true) => text.split(' ').filter(Boolean).map((card) => ({ card, up }));

/** Builds a game from face-up cards by pile; piles not given are empty. */
function setUp(piles, drawCount = 1) {
  const game = createGame({ drawCount });
  for (const pile of Object.keys(game.piles)) game.piles[pile] = cards(piles[pile] ?? '', pile !== 'stock');
  return game;
}

const names = (game, pile) => game.piles[pile].map(({ card }) => card).join(' ');
const allCards = (game) => Object.values(game.piles).flat().map(({ card }) => card).sort();
const suitRun = (suit, length = 13) => [...'A23456789TJQK'].slice(0, length).map((rank) => rank + suit).join(' ');

test('deals columns of one to seven cards with only the last face up', () => {
  const game = createGame({ rng: seededRng(1) });
  for (const column of COLUMNS) {
    assert.deepEqual(game.piles[column].map(({ up }) => up), [...Array(column).fill(false), true]);
  }
  assert.equal(game.piles.stock.length, 24);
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

test('only a king fills an empty column', () => {
  const game = setUp({ 0: '', 1: 'KH QS', 2: 'QD' });
  assert.equal(canMove(game, { pile: 1, index: 0 }, 0), true);
  assert.equal(canMove(game, { pile: 1, index: 1 }, 0), false);
  assert.equal(canMove(game, { pile: 2, index: 0 }, 0), false);
});

test('foundations build up from the ace in one suit', () => {
  const game = setUp({ S: 'AS', 0: '2S', 1: '2H', 2: '3S', 3: 'AH', 4: '3H 2S' });
  assert.equal(canMove(game, { pile: 0, index: 0 }, 'S'), true);
  assert.equal(canMove(game, { pile: 1, index: 0 }, 'S'), false);
  assert.equal(canMove(game, { pile: 1, index: 0 }, 'H'), false);
  assert.equal(canMove(game, { pile: 2, index: 0 }, 'S'), false);
  assert.equal(canMove(game, { pile: 3, index: 0 }, 'H'), true);
  assert.equal(canMove(game, { pile: 4, index: 0 }, 'H'), false, 'covered card');
});

test('moving a run keeps its order and turns over the card beneath', () => {
  const game = setUp({ 0: '9S', 1: '2C 8H 7S 6D' });
  game.piles[1][0].up = false;
  move(game, { pile: 1, index: 1 }, 0);
  assert.equal(names(game, 0), '9S 8H 7S 6D');
  assert.deepEqual(game.piles[1], [{ card: '2C', up: true }]);
  assert.equal(game.moves, 1);
});

test('only face-up column cards and the top of the waste and foundations move', () => {
  const game = setUp({ stock: '5C', waste: '2D 3D', S: 'AS 2S', 0: '9S 8H' });
  game.piles[0][0].up = false;
  const movable = (pile, index) => isMovable(game, { pile, index });
  assert.deepEqual([movable('waste', 0), movable('waste', 1)], [false, true]);
  assert.deepEqual([movable('S', 0), movable('S', 1)], [false, true]);
  assert.deepEqual([movable(0, 0), movable(0, 1)], [false, true]);
  assert.deepEqual([movable('stock', 0), movable(1, 0), movable(0, -1)], [false, false, false]);
});

test('a foundation card can return to a column', () => {
  const game = setUp({ H: 'AH 2H', 0: '3S' });
  move(game, { pile: 'H', index: 1 }, 0);
  assert.equal(names(game, 0), '3S 2H');
  assert.equal(names(game, 'H'), 'AH');
});

test('an illegal move throws and changes nothing', () => {
  const game = setUp({ 0: '8S', 1: '7C' });
  const before = structuredClone(game);
  assert.throws(() => move(game, { pile: 1, index: 0 }, 0), /Illegal/);
  assert.throws(() => move(game, { pile: 0, index: 0 }, 'waste'), /Illegal/);
  assert.throws(() => move(game, { pile: 0, index: 0 }, 'stock'), /Illegal/);
  assert.deepEqual(game, before);
});

test('drawing turns over one or three cards, then recycles the waste in order', () => {
  for (const [drawCount, waste] of [[1, '5C'], [3, '5C 4C 3C']]) {
    const game = setUp({ stock: '2C 3C 4C 5C' }, drawCount);
    draw(game);
    assert.equal(names(game, 'waste'), waste);
    assert.ok(game.piles.waste.every(({ up }) => up));
    while (game.piles.stock.length > 0) draw(game);
    assert.equal(names(game, 'waste'), '5C 4C 3C 2C');
    draw(game);
    assert.equal(names(game, 'stock'), '2C 3C 4C 5C');
    assert.ok(game.piles.stock.every(({ up }) => !up));
    assert.equal(names(game, 'waste'), '');
  }
});

test('drawing with no cards left does nothing', () => {
  const game = setUp({});
  draw(game);
  assert.equal(game.moves, 0);
  assert.equal(undo(game), false);
});

test('undo steps back through every action to the deal', () => {
  const { game, actions, seed } = findPlay();
  for (const _ of actions) assert.equal(undo(game), true);
  assert.equal(undo(game), false);
  assert.deepEqual(game.piles, createGame({ rng: seededRng(seed) }).piles);
  assert.equal(game.moves, 0);
});

test('the game is won when every foundation is full', () => {
  const full = Object.fromEntries(SUITS.map((suit) => [suit, suitRun(suit)]));
  assert.equal(isWon(setUp(full)), true);
  const game = setUp({ ...full, S: suitRun('S', 12), 0: 'KS' });
  assert.equal(isWon(game), false);
  move(game, { pile: 0, index: 0 }, 'S');
  assert.equal(isWon(game), true);
});

test('finishing needs every column face up, and with draw three an empty stock and waste', () => {
  const game = setUp({ stock: '3C', 0: 'KS QH' });
  assert.equal(canFinish(game), true);
  game.piles[0][0].up = false;
  assert.equal(canFinish(game), false);
  assert.equal(canFinish(setUp({ stock: '3C', 0: 'KS' }, 3)), false);
  assert.equal(canFinish(setUp({ waste: '3C', 0: 'KS' }, 3)), false);
  assert.equal(canFinish(setUp({ 0: 'KS' }, 3)), true);
  assert.equal(canFinish(setUp(Object.fromEntries(SUITS.map((s) => [s, suitRun(s)])))), false, 'already won');
});

for (const drawCount of [1, 3]) {
  test(`finishing always wins with draw ${drawCount}`, () => {
    const { game } = findPlay({ drawCount, until: canFinish });
    for (let step = 0; !isWon(game); step++) {
      assert.ok(step < 500);
      finishStep(game);
    }
    assert.deepEqual(allCards(game), makeDeck().sort());
  });
}

test('a game is active once a move stands, until it is won', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.equal(isActive(game), false);
  draw(game);
  assert.equal(isActive(game), true);
  undo(game);
  assert.equal(isActive(game), false);
  assert.equal(isActive(findPlay().game), false);
});
