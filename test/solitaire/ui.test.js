import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { cardName, seededRng } from '../../deck.js';
import { canFinish, canMove, COLUMNS, createGame, SUITS } from '../../solitaire/src/game.js';
import { serve } from '../site.js';
import { findPlay } from './player.js';

const VIEWPORTS = [
  [390, 844], [360, 640], [320, 568], [768, 1024],
  [1280, 800], [844, 390], [667, 375], [568, 320],
];

const PHONE = { hasTouch: true, isMobile: true };

let browser;
let site;
before(async () => { [browser, site] = await Promise.all([chromium.launch(), serve()]); });
after(async () => {
  await browser?.close();
  site?.close();
});

async function openGame(t, { seed = 1, viewport: [width, height] = VIEWPORTS[0], ...options } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, ...options });
  const errors = [];
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(`${site.url}solitaire/?seed=${seed}&delay=0`);
  return { page, errors };
}

const pile = (name) => `[data-pile="${name}"]`;
const cardsIn = (page, name) => page.locator(`${pile(name)} [data-card]`);

/** Taps the exposed strip at the top of a card, which overlapping cards leave uncovered. */
const tap = (page, card) => page.click(`[data-card="${card}"]`, { position: { x: 8, y: 3 } });
const tapPile = (page, name) => page.locator(`${pile(name)} button`).last().click();

/** Repeats a move or draw from `play` in the browser, keeping `game` in step. */
async function repeat(page, { piles }, action) {
  if (!action) return page.click('#stock');
  await tap(page, piles[action.from.pile][action.from.index].card);
  await tapPile(page, action.to);
}

/** Replays actions, tracking the piles by undoing the finished game back to its deal. */
async function replay(page, { game, actions }) {
  const states = [...game.past, game];
  for (const [i, action] of actions.entries()) await repeat(page, states[i], action);
}

/** Finds a seed whose deal has a move between columns. */
function findDeal() {
  for (let seed = 1; ; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    for (const column of COLUMNS.slice(1)) {
      const from = { pile: column, index: column };
      const to = COLUMNS.find((target) => canMove(game, from, target));
      if (to !== undefined) return { seed, from, to, card: game.piles[column][column].card };
    }
  }
}

const center = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return [x + width / 2, y + height / 2];
};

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

test('tapping a card highlights where it goes, and tapping there moves it', async (t) => {
  const { seed, from, to, card } = findDeal();
  const { page } = await openGame(t, { seed });
  await tap(page, card);
  assert.equal(await page.getAttribute(`[data-card="${card}"]`, 'aria-pressed'), 'true');
  assert.equal(await page.locator(`${pile(to)} .target`).count(), 1);
  await tapPile(page, to);
  assert.equal(await cardsIn(page, to).count(), to + 2);
  assert.equal(await cardsIn(page, from.pile).count(), from.pile);
  assert.equal(await page.locator(`${pile(from.pile)} .down`).count(), from.pile - 1, 'next card turned over');
  assert.equal(await page.locator('.target, .selected').count(), 0);
  assert.equal(await page.innerText('#moves'), 'Moves: 1');
  await page.click('#undo');
  assert.equal(await cardsIn(page, from.pile).count(), from.pile + 1);
  assert.equal(await page.innerText('#moves'), 'Moves: 0');
});

test('tapping a selected card with nowhere to go deselects it', async (t) => {
  const { seed, card } = findDeal();
  const { page } = await openGame(t, { seed });
  await tap(page, card);
  await tap(page, card);
  assert.equal(await page.locator('.target, .selected').count(), 0);
  assert.equal(await page.innerText('#moves'), 'Moves: 0');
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

for (const [device, options] of [
  ['a mouse', {}],
  ['touch, held upright', PHONE],
  ['touch, held sideways', { ...PHONE, viewport: [844, 390] }],
]) {
  const hasTouch = Boolean(options.hasTouch);
  test(`dragging moves a card, with ${device}`, async (t) => {
    const { seed, from, to, card } = findDeal();
    const { page, errors } = await openGame(t, { seed, ...options });
    const session = await page.context().newCDPSession(page);
    const drag = async (target) => {
      const points = [await center(page.locator(`[data-card="${card}"]`)), await center(target)];
      const middle = points[0].map((v, i) => (v + points[1][i]) / 2);
      const path = [points[0], middle, points[1]];
      if (!hasTouch) {
        await page.mouse.move(...path[0]);
        await page.mouse.down();
        for (const point of path.slice(1)) await page.mouse.move(...point);
        return page.mouse.up();
      }
      for (const [i, [x, y]] of path.entries()) {
        await session.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y }] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };

    const home = await page.locator(`[data-card="${card}"]`).boundingBox();
    await drag(page.locator('#stock'));
    assert.equal(await page.innerText('#moves'), 'Moves: 0', 'an illegal drop does nothing');
    assert.deepEqual(await page.locator(`[data-card="${card}"]`).boundingBox(), home);
    assert.equal(await page.locator('.target, .selected, .dragging').count(), 0);

    if (hasTouch) {
      const [x, y] = await center(page.locator(`[data-card="${card}"]`));
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 30, y: y - 20 }] });
      const [heldX, heldY] = await center(page.locator(`[data-card="${card}"]`));
      assert.ok(Math.abs(heldX - x - 30) < 1 && Math.abs(heldY - y + 20) < 1, 'the card follows the finger');
      await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    }

    await drag(page.locator(`${pile(to)} button`).last());
    assert.equal(await cardsIn(page, to).last().getAttribute('data-card'), card);
    assert.equal(await cardsIn(page, from.pile).count(), from.pile);
    assert.deepEqual(errors, []);
  });
}

test('the keyboard keeps its place after selecting a card', async (t) => {
  const { seed, card } = findDeal();
  const { page } = await openGame(t, { seed });
  await page.focus(`[data-card="${card}"]`);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.card), card);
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

describe('layout', { concurrency: 4 }, () => {
  for (const viewport of VIEWPORTS) {
    test(`everything fits at ${viewport.join('x')}, even the longest column`, async (t) => {
      const { page } = await openGame(t, { viewport });
      await page.click('#new-button');
      await page.getByRole('button', { name: 'Draw three' }).click();
      await page.click('#stock');
      const inside = async (locator) => {
        for (const element of await locator.all()) {
          const { x, y, width, height } = await element.boundingBox();
          assert.ok(x >= 0 && y >= 0 && x + width <= viewport[0] + 0.5 && y + height <= viewport[1] + 0.5,
            await element.evaluate((e) => e.outerHTML));
        }
      };
      await inside(page.locator('button:visible, h1, #moves'));

      await page.evaluate(async () => {
        const { layOut } = await import(document.querySelector('script[type=module]').src);
        const column = document.querySelector('[data-pile="6"]');
        const spare = [...document.querySelectorAll('[data-pile="5"] [data-card], [data-pile="4"] [data-card], [data-pile="3"] [data-card]')];
        column.append(...spare.slice(0, 12));
        layOut(column, [...Array(6).fill({ up: false }), ...Array(13).fill({ up: true })]);
      });
      const boxes = await Promise.all((await cardsIn(page, 6).all()).map((card) => card.boundingBox()));
      assert.equal(boxes.length, 19);
      const footer = await page.locator('footer').boundingBox();
      assert.ok(boxes.at(-1).y + boxes.at(-1).height <= footer.y + 0.5, 'column ends above the footer');
      for (let i = 7; i < 19; i++) assert.ok(boxes[i].y - boxes[i - 1].y >= 8, 'ranks stay visible');
    });
  }
});

describe('landscape', { concurrency: 4 }, () => {
  const onScreen = async (locator, [width, height]) => {
    for (const element of await locator.all()) {
      const box = await element.boundingBox();
      assert.ok(box.x >= -0.5 && box.y >= -0.5 && box.x + box.width <= width + 0.5 && box.y + box.height <= height + 0.5,
        await element.evaluate((e) => e.outerHTML));
    }
  };

  for (const viewport of [[390, 844], [320, 568], [768, 1024]]) {
    test(`the page turns sideways on a touch screen held upright at ${viewport.join('x')}`, async (t) => {
      const { page, errors } = await openGame(t, { viewport, ...PHONE });
      const [header, stock, foundations] = await Promise.all(
        ['header', '#stock', '#foundations'].map((id) => page.locator(id).boundingBox()));
      assert.ok(header.height > header.width, 'header runs down the side');
      assert.ok(Math.abs(header.x + header.width - viewport[0]) < 1, 'top edge is on the right');
      assert.ok(stock.width > stock.height, 'cards lie sideways');
      assert.ok(foundations.y > stock.y + stock.height, 'foundations follow the columns');
      await onScreen(page.locator('button:visible, h1, #moves'), viewport);

      for (const [button, dialog] of [['#new-button', '#new'], ['#rules-button', '#rules']]) {
        await page.click(button);
        const box = await page.locator(dialog).boundingBox();
        await onScreen(page.locator(dialog), viewport);
        assert.ok(Math.abs(box.x + box.width / 2 - viewport[0] / 2) < 1, 'centered');
        assert.ok(Math.abs(box.y + box.height / 2 - viewport[1] / 2) < 1, 'centered');
        assert.match(await page.locator(dialog).evaluate((e) => getComputedStyle(e).rotate), /90deg/);
        assert.equal(await page.locator(dialog).evaluate((e) => e.scrollTop), 0, 'opens at the start');
        await page.locator(`${dialog} button`).last().click();
      }
      assert.deepEqual(errors, []);
    });
  }

  test('turning the phone sideways shows the page upright', async (t) => {
    const { page } = await openGame(t, PHONE);
    await page.setViewportSize({ width: 844, height: 390 });
    const header = await page.locator('header').boundingBox();
    assert.deepEqual([header.x, header.y, header.width], [0, 0, 844]);
    await onScreen(page.locator('button:visible'), [844, 390]);
  });

  test('a tall desktop window is not turned', async (t) => {
    const { page } = await openGame(t);
    const header = await page.locator('header').boundingBox();
    assert.ok(header.width > header.height);
  });
});

test('loads only versioned styles and scripts', async (t) => {
  const { page } = await openGame(t);
  const urls = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
  const assets = urls.filter((url) => /\.(css|js)(\?|$)/.test(url));
  assert.equal(assets.length, 7);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});

test('waste cards are announced by name', async (t) => {
  const { page } = await openGame(t);
  await page.click('#stock');
  const card = await cardsIn(page, 'waste').getAttribute('data-card');
  assert.ok((await cardsIn(page, 'waste').getAttribute('aria-label')).endsWith(cardName(card)));
});
