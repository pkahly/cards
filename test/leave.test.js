import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './site.js';

const GAMES = [
  { path: 'golf/', play: async (page) => {
    await page.click('#stock');
    await page.click('#player button:nth-child(1)');
  } },
  { path: 'solitaire/', play: (page) => page.click('#stock') },
  { path: 'freecell/', play: async (page) => {
    await page.locator('[data-pile="0"] [data-card]').last().click();
    await page.locator('#cells button').first().click();
  } },
  { path: 'skyjo/', play: async (page) => {
    for (const card of [1, 2]) await page.click(`#player button:nth-child(${card})`);
    await page.click('#stock');
    await page.click('#player button:nth-child(1)');
  } },
  { path: 'blackjack/', play: (page) => page.click('#action') },
  { path: 'poker/', play: (page) => page.click('#action') },
  { path: 'tongits/', play: (page) => page.click('#action') },
  { path: 'pusoy/', play: (page) => page.click('#action') },
  { path: 'pusoy-dos/', play: (page) => page.click('#action') },
  { path: 'war/', play: (page) => page.click('#action') },
  { path: 'capitalism/', play: (page) => page.click('#action') },
];

let browser;
let site;
before(async () => { [browser, site] = await Promise.all([chromium.launch(), serve()]); });
after(async () => {
  await browser?.close();
  site?.close();
});

/** Opens a game from the landing page, answering the browser's own prompts with `accept`. */
async function openGame(t, path, { accept = true, ...options } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...options });
  const prompts = [];
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  page.on('dialog', (dialog) => {
    prompts.push(dialog.type());
    return accept ? dialog.accept() : dialog.dismiss();
  });
  await page.goto(site.url);
  await page.goto(`${site.url}${path}?seed=5&delay=0`);
  return { page, prompts };
}

for (const { path, play } of GAMES) describe(`leaving ${path}`, () => {
  test('is immediate before the first move', async (t) => {
    const { page, prompts } = await openGame(t, path);
    await page.click('#rules-button');
    await page.click('#rules button');
    await page.click('#games');
    await page.waitForURL(site.url);
    assert.deepEqual(prompts, []);
  });

  test('by the games link asks first, and can be cancelled', async (t) => {
    const { page, prompts } = await openGame(t, path);
    await play(page);
    const url = page.url();
    for (const cancel of [
      () => page.getByRole('button', { name: 'Keep playing' }).click(),
      () => page.keyboard.press('Escape'),
    ]) {
      await page.click('#games');
      assert.equal(await page.isVisible('#leave'), true);
      await cancel();
      assert.equal(await page.isVisible('#leave'), false);
      assert.equal(page.url(), url);
    }
    await page.click('#games');
    await page.getByRole('button', { name: 'Leave' }).click();
    await page.waitForURL(site.url);
    assert.deepEqual(prompts, [], 'asks only once');
  });

  test('by reloading or going back shows the browser\'s warning', async (t) => {
    const { page, prompts } = await openGame(t, path, { accept: false });
    await play(page);
    const url = page.url();
    for (const [i, leave] of ['reload', 'back'].entries()) {
      const prompted = page.waitForEvent('dialog');
      await page.evaluate((how) => { setTimeout(() => (how === 'back' ? history.back() : location.reload())); }, leave);
      await prompted;
      assert.equal(prompts.length, i + 1);
      assert.equal(page.url(), url);
    }
    assert.deepEqual(prompts, ['beforeunload', 'beforeunload']);
  });

  test('is not questioned when the games link opens a new tab', async (t) => {
    const { page } = await openGame(t, path);
    await play(page);
    const opened = page.context().waitForEvent('page');
    await page.click('#games', { modifiers: ['ControlOrMeta'] });
    await (await opened).close();
    assert.equal(await page.isVisible('#leave'), false);
  });

  test('question fits on a small touch screen', async (t) => {
    const { page } = await openGame(t, path, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
    await play(page);
    await page.click('#games');
    for (const element of [page.locator('#leave'), ...await page.locator('#leave button').all()]) {
      const { x, y, width, height } = await element.boundingBox();
      assert.ok(x >= 0 && y >= 0 && x + width <= 320 && y + height <= 568);
    }
  });
});
