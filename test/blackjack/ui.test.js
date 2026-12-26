import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHONE, tableOpener } from '../table.js';

const openGame = tableOpener('blackjack/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
/** Seeds by what they deal. */
const LOSS = 2; // 19 against 20
const BLACKJACK = 24;
const LONG_SPLIT = 17329; // a pair of twos, then six and seven cards when hitting to the end

const settled = (page) => page.waitForSelector('#action');
const labels = (page, selector) => page.locator(`${selector} .card`).evaluateAll((cards) =>
  cards.map((card) => card.getAttribute('aria-label').split(': ')[1]));

/** Asserts that visible elements are on screen, and that `apart` do not overlap each other. */
async function assertFits(page, [width, height]) {
  const boxes = (selector) => page.locator(selector).filter({ visible: true }).evaluateAll((all) =>
    all.map((element) => ({ ...element.getBoundingClientRect().toJSON(), html: element.outerHTML.slice(0, 80) })));
  for (const { x, y, right, bottom, html } of await boxes('.card, button, h1, h2, header span, #status')) {
    assert.ok(x >= -0.5 && y >= -0.5 && right <= width + 0.5 && bottom <= height + 0.5, `${html} on screen`);
  }
  const apart = await boxes('header, .cards, h2, #status, footer button, #bet');
  for (const [i, a] of apart.entries()) for (const b of apart.slice(i + 1)) {
    assert.ok(a.right <= b.x + 0.5 || b.right <= a.x + 0.5 || a.bottom <= b.y + 0.5 || b.bottom <= a.y + 0.5, `${a.html} overlaps ${b.html}`);
  }
}

test('starts with $100, betting in steps of $5', async (t) => {
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#money'), '$100');
  assert.equal(await page.innerText('#bet'), 'Bet $5');
  assert.equal(await page.isDisabled('#less'), true);
  await page.click('#more');
  assert.equal(await page.innerText('#bet'), 'Bet $10');
  await page.click('#less');
  assert.equal(await page.innerText('#bet'), 'Bet $5');
  for (let bet = 10; bet <= 100; bet += 5) await page.click('#more');
  assert.equal(await page.innerText('#bet'), 'Bet $100');
  assert.equal(await page.isDisabled('#more'), true);
  assert.deepEqual(errors, []);
});

test('a hand hides the dealer\'s second card and total until the player stands', async (t) => {
  const { page } = await openGame(t, { seed: LOSS });
  await page.click('#action');
  assert.equal(await page.innerText('#money'), '$95');
  assert.deepEqual(await labels(page, '#dealer'), ['jack of clubs', 'face down']);
  assert.equal(await page.innerText('#dealer-label'), 'Dealer: 10');
  assert.equal(await page.innerText('#hands h2'), 'You: 19 · $5');
  assert.equal(await page.isVisible('#action'), false);
  assert.equal(await page.isVisible('#more'), false);
  assert.equal(await page.isVisible('#split'), false);
  await page.click('#stand');
  await settled(page);
  assert.deepEqual(await labels(page, '#dealer'), ['jack of clubs', 'jack of spades']);
  assert.equal(await page.innerText('#dealer-label'), 'Dealer: 20');
  assert.equal(await page.innerText('#status'), 'You lose $5.');
  assert.equal(await page.innerText('#money'), '$95');
  assert.equal(await page.isVisible('#hit'), false);
});

test('blackjack pays 3 to 2, shown with cents', async (t) => {
  const { page } = await openGame(t, { seed: BLACKJACK });
  await page.click('#action');
  await settled(page);
  assert.equal(await page.innerText('#status'), 'Blackjack! You win $7.50.');
  assert.equal(await page.innerText('#money'), '$107.50');
});

test('losing all the money ends the game, and a new one starts at $100', async (t) => {
  const { page } = await openGame(t, { seed: LOSS });
  while (await page.isEnabled('#more')) await page.click('#more');
  await page.click('#action');
  assert.equal(await page.isVisible('#double'), true);
  assert.equal(await page.isDisabled('#double'), true, 'no money to double');
  await page.click('#stand');
  await settled(page);
  assert.equal(await page.innerText('#status'), "You lose $100. You're out of money!");
  assert.equal(await page.innerText('#money'), '$0');
  assert.equal(await page.innerText('#action'), 'New game');
  assert.equal(await page.isVisible('#more'), false);
  await page.click('#action');
  assert.equal(await page.innerText('#money'), '$100');
  assert.equal(await page.innerText('#bet'), 'Bet $5');
  assert.equal(await page.innerText('#action'), 'Deal');
});

for (const viewport of VIEWPORTS) {
  test(`split hands with many cards fit at ${viewport.join('x')}`, async (t) => {
    const { page, errors } = await openGame(t, { seed: LONG_SPLIT, viewport });
    await assertFits(page, viewport);
    await page.click('#action');
    await assertFits(page, viewport);
    await page.click('#split');
    assert.equal(await page.innerText('#money'), '$90');
    await assertFits(page, viewport);
    assert.equal(await page.locator('.hand').count(), 2);
    assert.equal(await page.locator('.hand').first().getAttribute('aria-current'), 'true');
    while (await page.isVisible('#hit')) await page.click('#hit');
    await settled(page);
    assert.deepEqual([(await labels(page, '.hand:nth-child(1)')).length, (await labels(page, '.hand:nth-child(2)')).length], [6, 7]);
    await assertFits(page, viewport);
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
  assert.equal(assets.length, 7);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
