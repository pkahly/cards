import test from 'node:test';
import assert from 'node:assert/strict';
import { settle } from '../payments.js';
import { seededRng } from '../deck.js';

test('settling never creates or loses money', () => {
  const rng = seededRng(5);
  for (let i = 0; i < 500; i++) {
    const units = Array.from({ length: 3 }, () => Math.floor(rng() * 20) - 10);
    units.push(-units.reduce((a, b) => a + b, 0));
    const amounts = units.map(() => 1 + Math.floor(rng() * 60));
    const payments = settle(units, amounts);
    assert.equal(payments.reduce((a, b) => a + b, 0), 0);
    payments.forEach((payment, seat) => {
      assert.ok(Number.isInteger(payment) && amounts[seat] + payment >= 0);
      assert.ok(units[seat] >= 0 ? payment >= 0 : payment <= 0);
    });
  }
});
