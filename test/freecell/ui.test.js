import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { canFinish, CELLS, COLUMNS, SUITS } from '../../freecell/src/game.js';
import { cardsIn, replay, tableOpener, tapPile } from '../table.js';
import { findPlay } from './player.js';

const openGame = tableOpener('freecell/');

/** Moves the last card of the first column to the first cell. */
async function fillCell(page) {
  await tapPile(page, 0);
  await tapPile(page, CELLS[0]);
}

test('deals the columns, with empty cells and foundations', async (t) => {
  const { page, errors } = await openGame(t);
  for (const column of COLUMNS) assert.equal(await cardsIn(page, column).count(), column < 4 ? 7 : 6);
  for (const name of [...CELLS, ...SUITS]) assert.equal(await cardsIn(page, name).count(), 0);
  assert.equal(await page.locator('.down').count(), 0);
  assert.equal(await page.getByRole('button', { name: /^Free cell \d: empty$/ }).count(), 4);
  assert.deepEqual(errors, []);
});

test('selecting a card offers every free cell, and a cell takes it', async (t) => {
  const { page } = await openGame(t);
  await tapPile(page, 0);
  assert.equal(await page.locator('#cells .target').count(), 4);
  await tapPile(page, CELLS[0]);
  assert.equal(await cardsIn(page, CELLS[0]).count(), 1);
  await tapPile(page, 1);
  assert.equal(await page.locator('#cells .target').count(), 3);
});

test('a new game asks before discarding progress', async (t) => {
  const { page } = await openGame(t);
  const deal = () => cardsIn(page, 0).evaluateAll((cards) => cards.map((card) => card.dataset.card).join());
  const first = await deal();
  await page.click('#new-button');
  assert.equal(await page.isVisible('#new'), false, 'nothing to lose');
  const second = await deal();
  assert.notEqual(second, first);

  await fillCell(page);
  await page.click('#new-button');
  await page.getByRole('button', { name: 'Keep playing' }).click();
  assert.equal(await page.innerText('#moves'), 'Moves: 1');
  await page.click('#new-button');
  await page.locator('#new').getByRole('button', { name: 'New game' }).click();
  assert.equal(await page.innerText('#moves'), 'Moves: 0');
  assert.notEqual(await deal(), second);
});

describe('playing to the end', { concurrency: 2 }, () => {
  test('a full game can be played to a win by tapping', { timeout: 120000 }, async (t) => {
    const played = findPlay();
    const { page, errors } = await openGame(t, { seed: played.seed });
    await replay(page, played);
    assert.match(await page.innerText('#status'), new RegExp(`You win.* ${played.actions.length} moves`));
    await page.click('#action');
    assert.equal(await page.innerText('#moves'), 'Moves: 0');
    assert.deepEqual(errors, []);
  });

  test('Finish plays out a game with no covered low cards', { timeout: 120000 }, async (t) => {
    const played = findPlay({ until: canFinish });
    const { page, errors } = await openGame(t, { seed: played.seed });
    assert.equal(await page.isVisible('#action'), false);
    await replay(page, played);
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.locator('#action:text-is("New game")').waitFor();
    for (const suit of SUITS) assert.equal(await cardsIn(page, suit).last().getAttribute('data-card'), `K${suit}`);
    assert.deepEqual(errors, []);
  });
});
