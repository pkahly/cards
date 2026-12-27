/** Behavior shared by the games of swapping cards against the computer. */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './site.js';

const VIEWPORTS = [
  [390, 844], [360, 640], [320, 568], [768, 1024],
  [1280, 800], [844, 390], [667, 375], [568, 320],
];

// Each seed has the player start.
const GAMES = [
  { name: 'golf', seed: 5, size: 6, assets: 13, start: async () => {} },
  { name: 'skyjo', seed: 2, size: 12, assets: 14, start: async (page) => {
    for (const card of [1, 2]) await page.click(`#player button:nth-child(${card})`);
  } },
];

let browser;
let site;
before(async () => { [browser, site] = await Promise.all([chromium.launch(), serve()]); });
after(async () => {
  await browser?.close();
  site?.close();
});

/** Opens a seeded game, ready for the player's first turn. */
async function openGame(t, { name, seed, start }, [width, height], delay = 700) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(`${site.url}${name}/?seed=${seed}&delay=${delay}`);
  await start(page);
  return { page, errors };
}

const face = async (page, selector) =>
  (await page.getAttribute(selector, 'aria-label')).split(': ')[1];

const overlaps = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Replaces the player's first card each turn, so the computer always finishes first, until `done` is visible. */
async function playUntil(page, done) {
  const next = page.locator(`${done}, #last-turn button, #action, #stock:enabled, #player .down:enabled`).filter({ visible: true });
  let alerts = 0;
  for (let step = 0; step < 500; step++) {
    await next.first().waitFor();
    if (await page.isVisible(done)) return alerts;
    if (await page.isVisible('#last-turn')) {
      alerts++;
      await page.click('#last-turn button');
    } else if (await page.isVisible('#action')) {
      await page.click('#action');
    } else if (await page.isDisabled('#stock')) {
      await page.locator('#player .down').first().click();
    } else {
      await page.click('#stock');
      await page.click('#player button:nth-child(1)');
    }
  }
  throw new Error(`${done} did not appear`);
}

for (const game of GAMES) describe(game.name, { concurrency: 3 }, () => {
  describe('held card', { concurrency: 4 }, () => {
    for (const viewport of VIEWPORTS) {
      test(`is enlarged over the piles beside the trash at ${viewport.join('x')}`, async (t) => {
        const { page, errors } = await openGame(t, game, viewport);
        assert.equal(await page.isVisible('#drawn'), false);
        assert.equal(await page.isVisible('#trash'), false);
        await page.click('#discard');
        const [drawn, trash, stock, discard] = await Promise.all(
          ['#drawn', '#trash', '#stock', '#discard'].map((id) => page.locator(id).boundingBox()));
        assert.ok(drawn.width > stock.width * 1.2, 'enlarged');
        assert.ok(overlaps(drawn, stock) && overlaps(drawn, discard), 'over both piles');
        assert.ok(trash.x >= drawn.x + drawn.width, 'trash beside the card');
        assert.ok(trash.x + trash.width <= viewport[0], 'trash on screen');
        const cards = await page.locator('.grid button').all();
        assert.equal(cards.length, 2 * game.size);
        for (const card of cards) {
          const box = await card.boundingBox();
          assert.ok(!overlaps(drawn, box) && !overlaps(trash, box), 'player cards uncovered');
        }
        assert.deepEqual(errors, []);
      });
    }

    test('piles are captioned Draw and Discard', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      const captions = page.locator('.piles > span');
      assert.deepEqual(await captions.allInnerTexts(), ['Draw', 'Discard']);
      for (const [i, id] of ['#stock', '#discard'].entries()) {
        const [caption, pile] = await Promise.all([captions.nth(i).boundingBox(), page.locator(id).boundingBox()]);
        assert.equal(caption.x, pile.x);
        assert.ok(caption.y >= pile.y + pile.height);
      }
      assert.doesNotMatch(await page.locator('body').evaluate((body) => body.outerHTML), /\bstock (or|card|pile)|Stock/);
    });

    test('loads only versioned styles and scripts', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      const urls = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
      const assets = urls.filter((url) => /\.(css|js)(\?|$)/.test(url));
      assert.equal(assets.length, game.assets);
      for (const url of assets) assert.match(url, /\?v=\w+$/);
    });

    test('trashing a taken discard puts it back and keeps the turn', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      const top = await face(page, '#discard');
      await page.click('#discard');
      assert.equal(await face(page, '#drawn'), top);
      await page.click('#trash');
      assert.equal(await face(page, '#discard'), top);
      assert.equal(await page.isVisible('#drawn'), false);
      assert.equal(await page.isEnabled('#stock'), true);
    });

    test('trashing a stock card discards it, then a card must be turned over', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      await page.click('#stock');
      const card = await face(page, '#drawn');
      await page.click('#trash');
      assert.equal(await face(page, '#discard'), card);
      assert.equal(await page.isEnabled('#stock'), false);
      assert.match(await page.innerText('#status'), /turn over/);
      const enabled = await page.locator('#player button').evaluateAll((cards) => cards.map((c) => !c.disabled));
      const down = await page.locator('#player button').evaluateAll((cards) => cards.map((c) => c.classList.contains('down')));
      assert.deepEqual(enabled, down);
      await page.click('#player button:nth-child(6)');
      assert.notEqual(await face(page, '#player button:nth-child(6)'), 'face down');
      assert.equal(await page.locator('#player button:enabled').count(), 0);
      await page.waitForSelector('#drawn');
      assert.equal(await page.isVisible('#trash'), false, 'no trash for the computer');
    });

    test('swapping ends the turn', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      await page.click('#stock');
      const card = await face(page, '#drawn');
      await page.click('#player button:nth-child(6)');
      assert.equal(await face(page, '#player button:nth-child(6)'), card);
      assert.equal(await page.isVisible('#drawn'), false);
      assert.equal(await page.isEnabled('#stock'), false);
    });
  });

  describe('last turn alert', () => {
    test('appears when the computer turns over its last card, then the player takes one turn', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0], 0);
      await playUntil(page, '#last-turn');
      assert.match(await page.innerText('#last-turn'), /last turn/i);
      assert.equal(await page.locator('#opponent .down').count(), 0);
      await page.click('#last-turn button');
      assert.equal(await page.isVisible('#last-turn'), false);
      await page.click('#stock');
      await page.click('#player button:nth-child(1)');
      assert.equal(await page.innerText('#action'), 'Next round');
    });

  });

  describe('score history', () => {
    const openHistory = async (page) => {
      await page.click('#scores-button');
      await page.click('#history-button');
    };

    test('starts empty', async (t) => {
      const { page } = await openGame(t, game, VIEWPORTS[0]);
      await openHistory(page);
      assert.match(await page.innerText('#history-summary'), /No finished games/);
      assert.equal(await page.isVisible('#history table'), false);
    });

    test('records a finished game once and keeps it after a reload', async (t) => {
      const { page, errors } = await openGame(t, game, VIEWPORTS[0], 0);
      const alerts = await playUntil(page, '#action:text-is("New game")');
      assert.equal(alerts, Number((await page.innerText('#round')).match(/\d+/)[0]));
      const totals = [await page.innerText('#player-total'), await page.innerText('#opponent-total')];
      await page.reload();
      await openHistory(page);
      const rows = page.locator('#history tbody tr');
      assert.equal(await rows.count(), 1);
      assert.deepEqual((await rows.locator('td').allInnerTexts()).slice(1, 3), totals);
      assert.deepEqual(errors, []);
    });

    for (const viewport of [[320, 568], [568, 320]]) {
      test(`summarizes games, newest first, and fits at ${viewport.join('x')}`, async (t) => {
        const { page } = await openGame(t, game, viewport);
        await page.evaluate(async (name) => {
          const { recordGame } = await import(new URL('../history.js', location.href));
          for (let i = 0; i < 40; i++) recordGame(name, [50, 40]);
          recordGame(name, [30, 30]);
          recordGame(name, [20, 35]);
        }, game.name);
        await openHistory(page);
        assert.equal(await page.innerText('#history-summary'), '42 games: 1 won, 40 lost, 1 tied');
        const rows = page.locator('#history tbody tr');
        assert.equal(await rows.count(), 42);
        const cells = async (i) => (await rows.nth(i).locator('td').allInnerTexts()).slice(1);
        assert.deepEqual(await cells(0), ['20', '35', 'Won']);
        assert.deepEqual(await cells(1), ['30', '30', 'Tied']);
        assert.deepEqual(await cells(2), ['50', '40', 'Lost']);
        assert.ok(await page.locator('#history .scroll').evaluate((e) => e.scrollWidth <= e.clientWidth), 'no clipped columns');
        const close = await page.locator('#history form button').boundingBox();
        assert.ok(close.y >= 0 && close.y + close.height <= viewport[1], 'close button on screen');
      });
    }
  });
});
