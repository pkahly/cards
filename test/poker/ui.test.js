import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels as labels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';

const openGame = tableOpener('poker/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, .cards, h2, #status, footer button';

/** Waits until it is the player's turn or the hand is over. */
const ready = (page) => page.waitForSelector('#action:visible, #call:visible');
const click = async (page, selector) => {
  await page.click(selector);
  await ready(page);
};
const isBetting = (page) => page.isVisible('#call');
const isOver = async (page) => /^(Next hand|New game)$/.test(await page.innerText('#action'));

/** Calls and keeps every card until the hand is over. */
async function playOut(page) {
  while (await isBetting(page) || !await isOver(page)) await click(page, await isBetting(page) ? '#call' : '#action');
}

/** Calls until it is time to draw. */
async function reachDraw(page) {
  await click(page, '#action');
  while (await isBetting(page)) await click(page, '#call');
  assert.match(await page.innerText('#action'), /^Keep all/);
}

test('dealing takes the antes and hides the computer\'s cards', async (t) => {
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#computer-label'), 'Computer: $100');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#pot'), 'Pot $0');
  assert.equal(await isBetting(page), false);
  await click(page, '#action');
  assert.equal(await page.innerText('#pot'), 'Pot $10');
  assert.equal(await page.innerText('#computer-label'), 'Computer: $95');
  assert.match(await page.innerText('#player-label'), /^You: \$95 · \w+/);
  assert.deepEqual(await labels(page, '#computer'), Array(5).fill('face down'));
  assert.equal((await labels(page, '#player')).filter((label) => / of /.test(label)).length, 5);
  assert.equal(await page.innerText('#call'), 'Check');
  assert.equal(await page.innerText('#raise'), 'Bet $5');
  assert.equal(await page.isVisible('#fold'), false);
  assert.equal(await page.isVisible('#action'), false);
  assert.equal(await page.isDisabled('#player button'), true);
  assert.deepEqual(errors, []);
});

test('chosen cards are replaced, and the others kept', async (t) => {
  const { page } = await openGame(t);
  await reachDraw(page);
  const before = await labels(page, '#player');
  const card = (n) => page.locator(`#player button:nth-child(${n})`);
  for (const n of [1, 3, 4]) await card(n).click();
  await card(4).click();
  assert.equal(await card(1).getAttribute('aria-pressed'), 'true');
  assert.equal(await card(4).getAttribute('aria-pressed'), 'false');
  assert.equal(await page.innerText('#action'), 'Draw 2');
  await click(page, '#action');
  const after = await labels(page, '#player');
  assert.deepEqual(after.map((label, i) => label === before[i]), [false, true, false, true, true]);
  assert.equal(await page.locator('[aria-pressed=true]').count(), 0);
  assert.match(await page.innerText('#computer-label'), / · drew \d$/);
});

test('a showdown shows the computer\'s hand, and the next hand can be dealt', async (t) => {
  for (let seed = 1; ; seed++) {
    const { page } = await openGame(t, { seed });
    await click(page, '#action');
    await playOut(page);
    if (/folds/.test(await page.innerText('#status'))) continue;
    assert.equal((await labels(page, '#computer')).includes('face down'), false);
    assert.match(await page.innerText('#status'), /(You win|Computer wins) the \$\d+ pot\.|split the \$\d+ pot\./);
    assert.match(await page.innerText('#computer-label'), / · (?!drew)/);
    assert.equal(await page.innerText('#pot'), 'Pot $0');
    await click(page, '#action');
    assert.deepEqual(await labels(page, '#computer'), Array(5).fill('face down'));
    return;
  }
});

test('folding loses the pot without showing the computer\'s cards', async (t) => {
  for (let seed = 1; ; seed++) {
    const { page } = await openGame(t, { seed });
    await click(page, '#action');
    while (!await page.isVisible('#fold') && !(await page.isVisible('#action') && await isOver(page))) {
      await click(page, await isBetting(page) ? '#call' : '#action');
    }
    if (!await page.isVisible('#fold')) continue;
    assert.match(await page.innerText('#call'), /^Call \$\d+$/);
    await click(page, '#fold');
    assert.match(await page.innerText('#status'), /^You fold\. Computer wins the \$\d+ pot\.$/);
    assert.deepEqual(await labels(page, '#computer'), Array(5).fill('face down'));
    return;
  }
});

test('the game ends when a player is out of money, and a new one starts at $100', async (t) => {
  const { page, errors } = await openGame(t);
  while (await page.innerText('#action') !== 'New game') {
    await click(page, '#action');
    while (await isBetting(page) || !await isOver(page)) {
      const choice = !await isBetting(page) ? '#action' : await page.isVisible('#raise') ? '#raise' : '#call';
      await click(page, choice);
    }
  }
  assert.match(await page.innerText('#status'), /(You're|Computer is) out of money!$/);
  assert.deepEqual([await page.innerText('#player-label'), await page.innerText('#computer-label')]
    .map((label) => Number(label.match(/\$(\d+)/)[1])).sort((a, b) => a - b), [0, 200]);
  await click(page, '#action');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#action'), 'Deal');
  assert.deepEqual(errors, []);
});

for (const viewport of VIEWPORTS) {
  test(`every step of a hand fits at ${viewport.join('x')}`, async (t) => {
    const { page, errors } = await openGame(t, { viewport });
    await assertFits(page, viewport, APART);
    await click(page, '#action');
    await assertFits(page, viewport, APART);
    await click(page, '#raise');
    while (await isBetting(page) || !await isOver(page)) {
      if (!await isBetting(page)) for (const card of await page.locator('#player button').all()) await card.click();
      await assertFits(page, viewport, APART);
      await click(page, await isBetting(page) ? '#call' : '#action');
    }
    await assertFits(page, viewport, APART);
    // The longest texts.
    await page.evaluate(() => {
      document.getElementById('computer-label').textContent = 'Computer: $195 · full house, queens over jacks';
      document.getElementById('player-label').textContent = 'You: $195 · full house, queens over jacks';
      document.getElementById('status').textContent = "Computer calls. Computer wins the $200 pot. You're out of money!";
    });
    await assertFits(page, viewport, APART);
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'Computer raises $10. Your turn.';
      document.getElementById('action').hidden = true;
      for (const id of ['playing', 'fold', 'raise']) document.getElementById(id).hidden = false;
      document.getElementById('call').textContent = 'Call $10';
      document.getElementById('raise').textContent = 'Raise $10';
    });
    await assertFits(page, viewport, APART);
    assert.deepEqual(errors, []);
  });
}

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
  assert.equal(assets.length, 10);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
