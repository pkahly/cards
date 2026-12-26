import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHands, handName } from '../hands.js';

test('hands rank from high card to straight flush, with kickers deciding ties', () => {
  const ascending = [
    '2S 3H 4D 5C 7S', 'QS JH 3D 8C 5S', 'AS JH 3D 8C 5S', '2S 2H 3D 4C 5S', '7S 7H 2D 9C QS', '7D 7C 2S 9H KS', 'AS AH 2D 3C 4S',
    '3S 3H 2D 2C 4S', 'KS KH 2D 2C 4S', 'KS KH 3D 3C 2S', 'KS KH 3D 3C 4S', '2S 2H 2D 3C 4S', 'AS 2H 3D 4C 5S', '2S 3H 4D 5C 6S',
    'TS JH QD KC AS', '2S 3S 4S 5S 7S', 'AS 3S 4S 5S 7S', '2S 2H 2D AC AS', '3S 3H 3D 2C 2S', '2S 2H 2D 2C AS', '3S 3H 3D 3C 2S',
    'AS 2S 3S 4S 5S', '9H TH JH QH KH', 'TH JH QH KH AH',
  ].map((hand) => hand.split(' '));
  for (const [i, low] of ascending.entries()) for (const high of ascending.slice(i + 1)) {
    assert.ok(compareHands(low, high) < 0, `${low} below ${high}`);
    assert.ok(compareHands(high, low) > 0, `${high} above ${low}`);
  }
  assert.equal(compareHands('KS KH 3D 3C 4S'.split(' '), '3S 4H KD 3H KC'.split(' ')), 0);
});

test('hands do not wrap around the ace into a straight', () => {
  assert.equal(handName('QS KH AD 2C 3S'.split(' ')), 'ace high');
});

test('hands have names', () => {
  const names = {
    'QS JH 3D 8C 5S': 'queen high',
    '6S 6H 2D 9C KS': 'pair of 6s',
    'KS KH TD TC 4S': 'two pair, kings and 10s',
    '7S 7H 7D 9C KS': 'three 7s',
    'AS 2H 3D 4C 5S': 'straight to the 5',
    'TS JH QD KC AS': 'straight to the ace',
    '2S 3S 4S 5S 7S': 'flush, 7 high',
    '2S 2H 2D AC AS': 'full house, 2s over aces',
    '3S 3H 3D 3C 2S': 'four 3s',
    '9H TH JH QH KH': 'straight flush to the king',
    'TH JH QH KH AH': 'royal flush',
  };
  for (const [hand, name] of Object.entries(names)) assert.equal(handName(hand.split(' ')), name);
});

test('three cards make a high card, pair or three of a kind', () => {
  const names = { 'QS KS AS': 'ace high', '6S 6H 2D': 'pair of 6s', '7S 7H 7D': 'three 7s' };
  for (const [hand, name] of Object.entries(names)) assert.equal(handName(hand.split(' ')), name);
});

test('hands of different sizes compare by rank, then by having more kickers', () => {
  const compare = (a, b) => Math.sign(compareHands(a.split(' '), b.split(' ')));
  for (const [low, high] of [
    ['KS KH 2C', 'KD KC 3D 4C 5C'], ['KS KH QC', 'KD KC QD 3C 2C'], ['AS KS QS', '2S 2H 3D 4C 5S'], ['AS KD 4C 3C 2C', '2S 2H 3C'],
  ]) {
    assert.equal(compare(low, high), -1, `${low} below ${high}`);
    assert.equal(compare(high, low), 1);
  }
});
