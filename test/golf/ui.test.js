import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableOpener } from '../table.js';

const openGame = tableOpener('golf/');

test('starts with the top row face up and the piles ready', async (t) => {
  const { page } = await openGame(t, { seed: 5 });
  for (const id of ['#player', '#opponent']) {
    const down = await page.locator(`${id} button`).evaluateAll((cards) =>
      cards.map((card) => card.classList.contains('down')));
    assert.deepEqual(down, [false, false, false, true, true, true]);
  }
  assert.equal(await page.isEnabled('#stock'), true);
});

test('the last turn alert does not appear when the player finishes first', async (t) => {
  const { page } = await openGame(t, { seed: 5 });
  await page.evaluate(() => {
    new MutationObserver(() => { window.alerted = true; })
      .observe(document.getElementById('last-turn'), { attributes: true });
  });
  for (const card of [4, 5, 6]) {
    await page.click('#stock:enabled');
    await page.click(`#player button:nth-child(${card})`);
  }
  await page.waitForSelector('#action');
  assert.equal(await page.evaluate(() => window.alerted), undefined);
});
