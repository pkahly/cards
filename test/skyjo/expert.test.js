import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import * as expert from '../../skyjo/src/expert.js';
import { createGame, makeDeck, nextRound } from '../../skyjo/src/game.js';
import { seededRng } from '../../deck.js';

const slots = (cards, up) => cards.trim().split(/\s+/).map((card, i) => ({ card, up: up.includes(i) }));

/** A game in which the player to move has `own`, and the rival has `rival`. */
function position(own, rival, top, seed = 1) {
  const deck = makeDeck();
  for (const card of [...own, ...rival].map((slot) => slot.card).concat(top)) deck.splice(deck.indexOf(card), 1);
  return {
    ...createGame({ rng: seededRng(seed) }), turn: 0, phase: 'draw', grids: [own, rival], discard: [top], stock: deck,
  };
}

const turn = (game) => {
  expert.draw(game);
  const { from } = game.drawn;
  return { from, index: expert.place(game) };
};

test('completes a column with the discard', () => {
  const game = position(slots('9 1 2 3  9 4 5 6  8 1 2 3', [0, 4]), slots('5 6 7 8  5 6 7 8  4 3 2 1', [0, 1]), '9');
  assert.deepEqual(turn(game), { from: 'discard', index: 8 });
});

test('leaves a high discard', () => {
  const game = position(slots('3 1 2 3  4 4 5 6  8 1 2 3', [0, 4]), slots('5 6 7 8  5 6 7 8  4 3 2 1', [0, 1]), '12');
  expert.draw(game);
  assert.equal(game.drawn.from, 'stock');
});

test('replaces its worst card on the last turn', () => {
  const up = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const game = position(slots('12 1 2 3  4 4 5 6  8 1 2 3', up.slice(0, 11)), slots('0 0 0 0  1 1 1 1  2 2 2 2', up), '-2');
  game.closer = 1;
  assert.deepEqual(turn(game), { from: 'discard', index: 0 });
});

test('ignores the identity of cards that it cannot see', () => {
  const up = [0, 1, 4];
  for (const top of ['-2', '3', '5', '9']) {
    const a = position(slots('9 1 2 3  7 4 5 6  8 1 2 3', up), slots('5 6 7 8  2 6 7 8  4 3 2 1', up), top);
    const b = position(slots('9 1 12 12  7 0 0 0  -2 -2 -1 -1', up), slots('5 6 0 0  2 0 -1 -1  12 12 11 11', up), top);
    b.stock.reverse();
    // The drawn card is seen once it is taken.
    for (const game of [a, b]) game.stock.push('4');
    assert.deepEqual(turn(a), turn(b), `discard ${top}`);
  }
});

test('beats the easy player', async () => {
  const WORKERS = 4;
  const SEEDS = 10;
  const leads = await Promise.all(Array.from({ length: WORKERS }, async (_, i) => {
    const workerData = Array.from({ length: SEEDS }, (_, seed) => i * SEEDS + seed);
    const [lead] = await once(new Worker(new URL('rounds.js', import.meta.url), { workerData }), 'message');
    return lead;
  }));
  const average = leads.reduce((a, b) => a + b) / (2 * WORKERS * SEEDS);
  assert.ok(average > 2, `${average} points a round`);
});

test('finishes games against itself without long standoffs', () => {
  const game = createGame({ rng: seededRng(7) });
  let start = 0;
  while (game.phase !== 'gameOver') {
    if (game.phase === 'roundOver') {
      nextRound(game);
      start = game.turns;
    }
    if (game.phase === 'reveal') expert.reveal(game);
    else turn(game);
    assert.ok(game.turns - start < 80, `round ${game.round} stalled`);
  }
  assert.ok(Math.max(...game.totals) >= 100);
});
