import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';
import { createGame, play } from '../../war/src/game.js';
import { cardName, seededRng } from '../../deck.js';

const openGame = tableOpener('war/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, h2, .deck, .fan, #status, footer button';

/** Finds a game for which `matches` is true after some turns. Returns its seed, turns and final state. */
function findGame(matches, maxTurns = 5000) {
  for (let seed = 1; seed < 20000; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    for (let turns = 1; turns <= maxTurns && game.phase !== 'gameOver'; turns++) {
      play(game);
      if (matches(game)) return { seed, turns, game };
    }
  }
  throw new Error('No such game');
}

const clickTimes = async (page, turns) => { for (let i = 0; i < turns; i++) await page.click('#action'); };
const shown = ({ table }) => table.map(({ card, up }) => (up ? cardName(card) : 'face down'));
const playAll = async (page) => {
  await page.click('#auto');
  await page.waitForFunction(() => document.getElementById('action').textContent === 'New game');
};

test('starts with 26 cards each and nothing on the table', async (t) => {
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#computer-label'), 'Computer: 26 cards');
  assert.equal(await page.innerText('#player-label'), 'You: 26 cards');
  assert.deepEqual(await cardLabels(page, '#player'), ['face down', 'empty']);
  assert.equal(await page.innerText('#action'), 'Play');
  assert.deepEqual(errors, []);
});

for (const [winner, text, sizes] of [[0, 'You win 2 cards.', [27, 25]], [1, 'Computer wins 2 cards.', [25, 27]]]) {
  test(`shows a battle: ${text}`, async (t) => {
    const { seed, game } = findGame((g) => g.winner === winner, 1);
    const { page } = await openGame(t, { seed });
    await page.click('#action');
    assert.deepEqual(await cardLabels(page, '#player .fan'), shown(game.players[0]));
    assert.deepEqual(await cardLabels(page, '#computer .fan'), shown(game.players[1]));
    assert.equal(await page.innerText('#status'), text);
    assert.equal(await page.innerText('#player-label'), `You: ${sizes[0]} cards`);
    assert.equal(await page.innerText('#computer-label'), `Computer: ${sizes[1]} cards`);
    assert.equal(await page.locator('.winner').getAttribute('id'), winner === 0 ? 'player' : 'computer');
  });
}

test('a tie leads to a war', async (t) => {
  const { seed, game } = findGame((g) => g.phase === 'war', 1);
  const { page } = await openGame(t, { seed });
  await page.click('#action');
  assert.equal(await page.innerText('#status'), "It's a tie: war!");
  assert.equal(await page.innerText('#action'), 'War!');
  assert.equal(await page.locator('.winner').count(), 0);
  play(game);
  await page.click('#action');
  assert.equal((await cardLabels(page, '#player .fan')).length, 3);
  assert.deepEqual(await cardLabels(page, '#player .fan'), shown(game.players[0]));
});

test('auto-play can be stopped, and plays on one turn at a time', async (t) => {
  const { page } = await openGame(t);
  // Checked and stopped within the browser, so that no turn passes in between.
  const [pressed, disabled] = await page.evaluate(() => {
    const [auto, action] = ['auto', 'action'].map((id) => document.getElementById(id));
    auto.click();
    const state = [auto.getAttribute('aria-pressed'), action.disabled];
    auto.click();
    auto.click();
    auto.click();
    return state;
  });
  assert.deepEqual([pressed, disabled], ['true', true]);
  assert.equal(await page.getAttribute('#auto', 'aria-pressed'), 'false');
  const before = await page.innerHTML('main');
  await page.waitForTimeout(100);
  assert.equal(await page.innerHTML('main'), before);
  assert.equal(await page.isEnabled('#action'), true);
});

for (const [name, matches, text] of [
  ['all the cards', (g) => g.winner === 0 && !g.shortOfCards, 'You have all the cards. You win!'],
  ['none of the cards', (g) => g.winner === 1 && !g.shortOfCards, 'Computer has all the cards. Computer wins!'],
  ['a computer short of cards', (g) => g.winner === 0 && g.shortOfCards, 'Computer is short of cards for a war. You win!'],
  ['a player short of cards', (g) => g.winner === 1 && g.shortOfCards, 'You are short of cards for a war. Computer wins!'],
]) test(`auto-play reaches the end of a game, with ${name}`, async (t) => {
  const { seed } = findGame((g) => g.phase === 'gameOver' && matches(g), 150);
  const { page, errors } = await openGame(t, { seed });
  await playAll(page);
  assert.equal(await page.innerText('#status'), text);
  assert.equal(await page.isVisible('#auto'), false);
  await page.click('#action');
  assert.equal(await page.innerText('#player-label'), 'You: 26 cards');
  assert.equal(await page.isVisible('#auto'), true);
  assert.equal(await page.getAttribute('#auto', 'aria-pressed'), 'false');
  assert.deepEqual(errors, []);
});

const longWar = findGame((g) => g.players[0].table.length >= 7, 10);
for (const viewport of VIEWPORTS) test(`a long war fits at ${viewport.join('x')}`, async (t) => {
  const { page } = await openGame(t, { seed: longWar.seed, viewport });
  await assertFits(page, viewport, APART);
  await clickTimes(page, longWar.turns);
  assert.equal((await cardLabels(page, '#player .fan')).length, 7);
  await assertFits(page, viewport, APART);
  const [first, second] = await page.locator('#player .fan .card').evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().x));
  assert.ok(second - first >= 8, 'overlapping cards stay visible');
  // The longest text.
  await page.evaluate(() => { document.getElementById('status').textContent = 'Computer is short of cards for a war. You win!'; });
  await assertFits(page, viewport, APART);
});

test('the rules fit on a small touch screen', async (t) => {
  const { page } = await openGame(t, { viewport: [320, 568], ...PHONE });
  await page.click('#rules-button');
  const { y, height } = await page.locator('#rules').boundingBox();
  assert.ok(y >= 0 && y + height <= 568);
  await page.click('#rules button');
  assert.equal(await page.isVisible('#rules'), false);
});

test('loads only versioned styles and scripts', async (t) => {
  const { page } = await openGame(t);
  const urls = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
  const assets = urls.filter((url) => /\.(css|js)(\?|$)/.test(url));
  assert.equal(assets.length, 8);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
