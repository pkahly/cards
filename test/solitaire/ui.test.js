import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { cardName, seededRng } from '../../deck.js';
import { canFinish, COLUMNS, createGame, SUITS } from '../../solitaire/src/game.js';
import { cardsIn, pile, replay, tableOpener } from '../table.js';
import { findPlay } from './player.js';

const openGame = tableOpener('solitaire/');

test('deals the columns, stock and empty foundations', async (t) => {
  const { page, errors } = await openGame(t);
  for (const column of COLUMNS) {
    assert.equal(await cardsIn(page, column).count(), column + 1);
    assert.equal(await page.locator(`${pile(column)} .down`).count(), column);
  }
  for (const suit of SUITS) assert.equal(await cardsIn(page, suit).count(), 0);
  assert.match(await page.getAttribute('#stock', 'aria-label'), /24 cards/);
  assert.equal(await page.isEnabled('#undo'), false);
  assert.deepEqual(errors, []);
});

test('face-down cards are announced only as face down', async (t) => {
  const { page } = await openGame(t);
  for (const card of await page.locator('.pile .down').all()) {
    assert.match(await card.getAttribute('aria-label'), /face down$/);
    assert.equal(await card.isEnabled(), false);
  }
});

test('double-tapping sends a card to its foundation', async (t) => {
  let seed = 1;
  let column;
  let card;
  do {
    const { piles } = createGame({ rng: seededRng(++seed) });
    column = COLUMNS.find((c) => piles[c].at(-1).card[0] === 'A');
    card = piles[column]?.at(-1).card;
  } while (column === undefined);
  const { page } = await openGame(t, { seed });
  await page.dblclick(`[data-card="${card}"]`);
  assert.equal(await cardsIn(page, card[1]).count(), 1);
});

test('a new game can draw three', async (t) => {
  const { page } = await openGame(t);
  await page.click('#stock');
  assert.equal(await cardsIn(page, 'waste').count(), 1);
  await page.click('#new-button');
  await page.getByRole('button', { name: 'Draw three' }).click();
  assert.equal(await page.isVisible('#new'), false);
  assert.equal(await page.innerText('#moves'), 'Moves: 0');
  await page.click('#stock');
  assert.equal(await cardsIn(page, 'waste').count(), 3);
  assert.equal(await page.locator(`${pile('waste')} [data-card]:enabled`).count(), 1);
  assert.match(await page.getAttribute('#stock', 'aria-label'), /21 cards/);
});

test('cancelling a new game keeps the current one', async (t) => {
  const { page } = await openGame(t);
  await page.click('#stock');
  await page.click('#new-button');
  await page.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await page.innerText('#moves'), 'Moves: 1');
});

describe('playing to the end', { concurrency: 2 }, () => {
  test('a full game can be played to a win by tapping', { timeout: 120000 }, async (t) => {
    const played = findPlay();
    const { page, errors } = await openGame(t, { seed: played.seed });
    await replay(page, played);
    assert.match(await page.innerText('#status'), new RegExp(`You win.* ${played.actions.length} moves`));
    await page.click('#action');
    assert.equal(await page.isVisible('#new'), true);
    assert.deepEqual(errors, []);
  });

  test('Finish plays out a game with every card face up', { timeout: 120000 }, async (t) => {
    const played = findPlay({ until: canFinish });
    const { page, errors } = await openGame(t, { seed: played.seed });
    assert.equal(await page.isVisible('#action'), false);
    await replay(page, played);
    assert.equal(await page.innerText('#action'), 'Finish');
    await page.click('#action');
    await page.locator('#action:text-is("New game")').waitFor();
    for (const suit of SUITS) assert.equal(await cardsIn(page, suit).last().getAttribute('data-card'), `K${suit}`);
    assert.deepEqual(errors, []);
  });
});

test('waste cards are announced by name', async (t) => {
  const { page } = await openGame(t);
  await page.click('#stock');
  const card = await cardsIn(page, 'waste').getAttribute('data-card');
  assert.ok((await cardsIn(page, 'waste').getAttribute('aria-label')).endsWith(cardName(card)));
});
