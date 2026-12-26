import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDraw, chooseFlip, choosePlacement, playTurn } from '../../skyjo/src/ai.js';
import { createGame, nextRound } from '../../skyjo/src/game.js';
import { seededRng } from '../../deck.js';

const grid = (cards, up) => cards.trim().split(/\s+/).map((card, i) => ({ card, up: up.includes(i) }));
const upTo = (count) => Array.from({ length: count }, (_, i) => i);
const LOW = grid('0 0 0 0  1 1 1 1  0 0 0 0', upTo(12));
const HIGH = grid('9 8 9 8  7 9 7 9  9 8 9 8', upTo(12));
const early = { rival: grid('5 5 5 5  5 5 5 5  5 5 5 5', [0, 1]), lastTurn: false };

test('takes a discard that completes a column', () => {
  const g = grid('9 1 2 3  9 4 5 6  8 1 2 3', [0, 4]);
  assert.equal(chooseDraw(g, '9', early), 'discard');
  assert.equal(choosePlacement(g, '9', early), 8);
});

test('takes a low discard but leaves a high one', () => {
  const g = grid('9 1 2 3  7 4 5 6  8 1 2 3', [0, 1]);
  assert.equal(chooseDraw(g, '-2', early), 'discard');
  assert.equal(choosePlacement(g, '-2', early), 0);
  assert.equal(chooseDraw(g, '12', early), 'stock');
  assert.equal(choosePlacement(g, '12', early), null);
});

test('does not clear a column of negative cards', () => {
  const g = grid('-2 9 2 3  -2 4 5 6  8 1 2 3', [0, 1, 4]);
  assert.notEqual(choosePlacement(g, '-2', early), 8);
});

test('avoids ending the round behind', () => {
  const g = grid('5 6 7 8  6 7 8 9  5 6 7 9', upTo(11));
  assert.notEqual(choosePlacement(g, '4', { rival: LOW, lastTurn: false }), null, 'turning over would end it');
  assert.notEqual(choosePlacement(g, '4', { rival: LOW, lastTurn: false }), 11);
});

test('ends the round when well ahead', () => {
  const g = grid('0 1 0 1  1 0 1 0  0 1 0 9', upTo(11));
  assert.equal(choosePlacement(g, '1', { rival: HIGH, lastTurn: false }), 11);
});

test('replaces its worst card on the last turn', () => {
  const g = grid('12 1 2 3  4 4 5 6  8 1 2 3', upTo(10));
  assert.equal(choosePlacement(g, '4', { rival: LOW, lastTurn: true }), 0);
});

test('turns over only face-down cards', () => {
  assert.equal(chooseFlip(grid('5 6 7 8  6 7 8 9  5 6 7 9', upTo(11)), early), 11);
});

test('decisions ignore the identity of face-down cards', () => {
  const a = grid('9 1 2 3  7 4 5 6  8 1 2 3', [0, 1, 4]);
  const b = grid('9 1 12 12  7 0 0 0  -2 -2 -2 -2', [0, 1, 4]);
  const [viewA, viewB] = [a, b].map((rival) => ({ rival, lastTurn: false }));
  for (const card of ['-2', '0', '3', '5', '7', '9', '12']) {
    assert.equal(chooseDraw(a, card, viewA), chooseDraw(b, card, viewB));
    assert.equal(choosePlacement(a, card, viewA), choosePlacement(b, card, viewB));
  }
});

test('two computer players finish 100 full games, seldom doubled', () => {
  let rounds = 0;
  let doubled = 0;
  for (let seed = 0; seed < 100; seed++) {
    const g = createGame({ rng: seededRng(seed) });
    let turns = 0;
    while (g.phase !== 'gameOver') {
      if (g.phase === 'roundOver') nextRound(g);
      playTurn(g);
      assert.ok(++turns < 5000, `seed ${seed} stalled`);
      if (g.phase === 'roundOver' || g.phase === 'gameOver') {
        rounds++;
        doubled += g.doubled;
      }
    }
    assert.ok(Math.max(...g.totals) >= 100);
  }
  assert.ok(doubled / rounds < 0.25, `${doubled} of ${rounds} rounds doubled`);
});
