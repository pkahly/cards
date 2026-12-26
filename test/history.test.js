import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadHistory, recordGame } from '../history.js';

let items;
const setStorage = (descriptor) =>
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });

beforeEach(() => {
  items = new Map();
  setStorage({ value: {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  } });
});

test('history starts empty', () => {
  assert.deepEqual(loadHistory('golf'), []);
});

test('keeps every game in order with its date and scores', () => {
  for (let i = 0; i < 500; i++) recordGame('golf', [i, 7], new Date(i));
  const games = loadHistory('golf');
  assert.equal(games.length, 500);
  assert.deepEqual(games[1], { date: '1970-01-01T00:00:00.001Z', scores: [1, 7] });
});

test('each card game has its own history', () => {
  recordGame('golf', [1, 2]);
  recordGame('rummy', [3, 4]);
  assert.deepEqual(loadHistory('golf').map(({ scores }) => scores), [[1, 2]]);
  assert.deepEqual(loadHistory('rummy').map(({ scores }) => scores), [[3, 4]]);
});

test('unreadable data counts as empty', () => {
  recordGame('golf', [1, 2]);
  for (const bad of ['{oops', '{}', 'null']) {
    for (const key of items.keys()) items.set(key, bad);
    assert.deepEqual(loadHistory('golf'), []);
  }
});

test('blocked storage does not interrupt play', () => {
  setStorage({ get() { throw new Error('blocked'); } });
  recordGame('golf', [1, 2]);
  assert.deepEqual(loadHistory('golf'), []);
});
