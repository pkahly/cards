import test from 'node:test';
import assert from 'node:assert/strict';
import { gameOverText, rivalNames } from '../rivals.js';
import { seededRng } from '../deck.js';

test('rivals have different names', () => {
  const names = rivalNames(3, seededRng(1));
  assert.equal(new Set(names).size, 3);
  assert.notDeepEqual(rivalNames(3, seededRng(2)), names);
});

test('the end of a game names who has no money and who has the most', () => {
  assert.equal(gameOverText(['You', 'Mary', 'John'], [0, 150, 150]), 'Out of money: You. Most money: Mary and John.');
  assert.equal(gameOverText(['You', 'Mary', 'John', 'Mark'], [0, 0, 400, 0]), 'Out of money: You, Mary and Mark. Most money: John.');
});
