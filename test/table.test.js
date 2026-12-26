/** Behavior shared by every game that is played on a table of piles. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from '../deck.js';
import * as freecell from '../freecell/src/game.js';
import * as solitaire from '../solitaire/src/game.js';
import { cardsIn, PHONE, pile, tableOpener, tap, tapPile } from './table.js';

const VIEWPORTS = [
  [390, 844], [360, 640], [320, 568], [768, 1024],
  [1280, 800], [844, 390], [667, 375], [568, 320],
];

// The longest column is seven dealt cards, ending with a king, and the twelve ranks below it.
const GAMES = [
  { path: 'solitaire/', rules: solitaire, longest: { column: 6, down: 6 }, prepare: async (page) => {
    await page.click('#new-button');
    await page.getByRole('button', { name: 'Draw three' }).click();
    await page.click('#stock');
  } },
  { path: 'freecell/', rules: freecell, longest: { column: 0, down: 0 }, prepare: async () => {} },
];

const openTable = tableOpener();

/** Finds a seed whose deal has a move between columns that uncovers a card. */
function findDeal({ COLUMNS, canMove, createGame }) {
  for (let seed = 1; ; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    for (const column of COLUMNS) {
      const from = { pile: column, index: game.piles[column].length - 1 };
      const to = COLUMNS.find((target) => canMove(game, from, target));
      if (from.index > 0 && to !== undefined) {
        return { seed, from, to, toLength: game.piles[to].length, card: game.piles[column].at(-1).card };
      }
    }
  }
}

const center = async (locator) => {
  const { x, y, width, height } = await locator.boundingBox();
  return [x + width / 2, y + height / 2];
};

const assertOnScreen = async (locator, [width, height]) => {
  for (const element of await locator.all()) {
    const box = await element.boundingBox();
    assert.ok(box.x >= -0.5 && box.y >= -0.5 && box.x + box.width <= width + 0.5 && box.y + box.height <= height + 0.5,
      await element.evaluate((e) => e.outerHTML));
  }
};

for (const { path, rules, longest, prepare } of GAMES) describe(path, { concurrency: 4 }, () => {
  const openGame = (t, options) => openTable(t, { path, ...options });

  test('tapping a card highlights where it goes, and tapping there moves it', async (t) => {
    const { seed, from, to, toLength, card } = findDeal(rules);
    const { page } = await openGame(t, { seed });
    await tap(page, card);
    assert.equal(await page.getAttribute(`[data-card="${card}"]`, 'aria-pressed'), 'true');
    assert.equal(await page.locator(`${pile(to)} .target`).count(), 1);
    await tapPile(page, to);
    assert.equal(await cardsIn(page, to).count(), toLength + 1);
    assert.equal(await cardsIn(page, from.pile).count(), from.index);
    assert.equal(await cardsIn(page, from.pile).last().isEnabled(), true, 'the uncovered card can be played');
    assert.equal(await page.locator('.target, .selected').count(), 0);
    assert.equal(await page.innerText('#moves'), 'Moves: 1');
    await page.click('#undo');
    assert.equal(await cardsIn(page, from.pile).count(), from.index + 1);
    assert.equal(await page.innerText('#moves'), 'Moves: 0');
  });

  test('tapping anywhere on a column moves the selected card there', async (t) => {
    const { seed, to, toLength, card } = findDeal(rules);
    const { page } = await openGame(t, { seed });
    await tap(page, card);
    const { x, y } = await cardsIn(page, to).first().boundingBox();
    await page.mouse.click(x + 8, y + 3);
    assert.equal(await cardsIn(page, to).count(), toLength + 1);
  });

  test('tapping a selected card that cannot go to a foundation deselects it', async (t) => {
    const { seed, card } = findDeal(rules);
    const { page } = await openGame(t, { seed });
    await tap(page, card);
    await tap(page, card);
    assert.equal(await page.locator('.target, .selected').count(), 0);
    assert.equal(await page.innerText('#moves'), 'Moves: 0');
  });

  for (const [device, options] of [
    ['a mouse', {}],
    ['touch, held upright', PHONE],
    ['touch, held sideways', { ...PHONE, viewport: [844, 390] }],
  ]) {
    const hasTouch = Boolean(options.hasTouch);
    test(`dragging moves a card, with ${device}`, async (t) => {
      const { seed, from, to, card } = findDeal(rules);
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
      await drag(cardsIn(page, from.pile).first());
      assert.equal(await page.innerText('#moves'), 'Moves: 0', 'a drop on its own column does nothing');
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
      assert.equal(await cardsIn(page, from.pile).count(), from.index);
      assert.deepEqual(errors, []);
    });
  }

  test('the keyboard keeps its place after selecting a card', async (t) => {
    const { seed, card } = findDeal(rules);
    const { page } = await openGame(t, { seed });
    await page.focus(`[data-card="${card}"]`);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.card), card);
  });

  for (const viewport of VIEWPORTS) {
    test(`everything fits at ${viewport.join('x')}, even the longest column`, async (t) => {
      const { page } = await openGame(t, { viewport });
      await prepare(page);
      await assertOnScreen(page.locator('button:visible, h1, #moves'), viewport);

      await page.evaluate(async ({ column, down }) => {
        const { layOut } = await import('../table.js');
        const element = document.querySelector(`[data-pile="${column}"]`);
        const spare = [...document.querySelectorAll('#tableau [data-card]')].filter((card) => !element.contains(card));
        element.append(...spare.slice(0, 12));
        layOut(element, Array.from({ length: 19 }, (_, i) => ({ up: i >= down })));
      }, longest);
      const boxes = await Promise.all((await cardsIn(page, longest.column).all()).map((card) => card.boundingBox()));
      assert.equal(boxes.length, 19);
      const footer = await page.locator('footer').boundingBox();
      assert.ok(boxes.at(-1).y + boxes.at(-1).height <= footer.y + 0.5, 'column ends above the footer');
      for (let i = longest.down + 1; i < 19; i++) assert.ok(boxes[i].y - boxes[i - 1].y >= 8, 'ranks stay visible');
    });
  }

  for (const viewport of [[390, 844], [320, 568], [768, 1024]]) {
    test(`the page turns sideways on a touch screen held upright at ${viewport.join('x')}`, async (t) => {
      const { page, errors } = await openGame(t, { viewport, ...PHONE });
      const [header, first, foundations] = await Promise.all(
        ['header', 'main button', '#foundations'].map((id) => page.locator(id).first().boundingBox()));
      assert.ok(header.height > header.width, 'header runs down the side');
      assert.ok(Math.abs(header.x + header.width - viewport[0]) < 1, 'top edge is on the right');
      assert.ok(first.width > first.height, 'cards lie sideways');
      assert.ok(foundations.y > first.y + first.height, 'foundations follow the columns');
      await assertOnScreen(page.locator('button:visible, h1, #moves'), viewport);

      for (const dialog of ['#new', '#rules']) {
        await page.locator(dialog).evaluate((e) => e.showModal());
        const box = await page.locator(dialog).boundingBox();
        await assertOnScreen(page.locator(dialog), viewport);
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
    await assertOnScreen(page.locator('button:visible'), [844, 390]);
  });

  test('a tall desktop window is not turned', async (t) => {
    const { page } = await openGame(t);
    const header = await page.locator('header').boundingBox();
    assert.ok(header.width > header.height);
  });

  test('loads only versioned styles and scripts', async (t) => {
    const { page } = await openGame(t);
    const urls = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name));
    const assets = urls.filter((url) => /\.(css|js)(\?|$)/.test(url));
    assert.equal(assets.length, 10);
    for (const url of assets) assert.match(url, /\?v=\w+$/);
  });
});
