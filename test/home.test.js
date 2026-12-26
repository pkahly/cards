import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './site.js';

const GAMES = [
  ['Skyjo', 'skyjo/', '#player button'],
  ['Golf', 'golf/', '#player button'],
  ['Solitaire', 'solitaire/', '[data-card]'],
  ['FreeCell', 'freecell/', '[data-card]'],
  ['Blackjack', 'blackjack/', '#action'],
  ['Poker', 'poker/', '#action'],
  ['Tong-its', 'tongits/', '#action'],
  ['Pusoy', 'pusoy/', '#action'],
  ['Pusoy Dos', 'pusoy-dos/', '#action'],
  ['War', 'war/', '#action'],
  ['Capitalism', 'capitalism/', '#action'],
];

let browser;
let site;
before(async () => { [browser, site] = await Promise.all([chromium.launch(), serve()]); });
after(async () => {
  await browser?.close();
  site?.close();
});

/** Opens the landing page, collecting script errors and failed requests. */
async function openHome(t, [width, height]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('response', (response) => { if (!response.ok()) problems.push(response.url()); });
  await page.goto(site.url);
  return { page, problems };
}

for (const [name, path, cards] of GAMES) test(`choosing ${name} opens the game, and its games link returns`, async (t) => {
  const { page, problems } = await openHome(t, [390, 844]);
  await page.getByRole('link', { name, exact: true }).click();
  await page.waitForURL(`${site.url}${path}`);
  assert.equal(await page.locator(cards).first().isVisible(), true);
  await page.getByRole('link', { name: 'All games' }).click();
  await page.waitForURL(site.url);
  await page.getByRole('heading', { name: 'Choose a game' }).waitFor();
  assert.deepEqual(problems, []);
});

test('lists the games in order', async (t) => {
  const { page } = await openHome(t, [390, 844]);
  assert.deepEqual(await page.locator('li strong').allInnerTexts(), GAMES.map(([name]) => name));
});

for (const viewport of [[320, 568], [390, 844], [568, 320], [844, 390], [932, 430], [768, 1024], [1100, 600], [1280, 800]]) {
  test(`the game choices fit at ${viewport.join('x')}`, async (t) => {
    const { page } = await openHome(t, viewport);
    for (const [name] of GAMES) {
      const box = await page.getByRole('link', { name, exact: true }).boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= viewport[0]);
      assert.ok(box.y >= 0 && box.y + box.height <= viewport[1]);
      assert.ok(box.height >= 44, 'large enough to tap');
    }
  });
}
