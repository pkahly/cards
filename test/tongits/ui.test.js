import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels as labels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';

const openGame = tableOpener('tongits/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, #right, #left, #piles, #player-label, #player-melds, #player .card, #status, footer button';

/** Waits until the player can act or the hand is over. */
const ready = (page) => page.waitForSelector('#action:visible, #fold:visible, #stock:enabled, #player button:enabled');
const click = async (page, selector) => {
  await page.click(selector);
  await ready(page);
};
const isOver = (page) => page.isVisible('#action');
const hand = (page) => labels(page, '#player');
const rivalNames = (page) => Promise.all(['right', 'left'].map(async (id) => (await page.innerText(`#${id}-label`)).split(':')[0]));

/** Deals the first seed where `isWanted(page)` holds when the player can first act. */
async function dealWhere(t, isWanted) {
  for (let seed = 1; seed < 80; seed++) {
    const { page, errors } = await openGame(t, { seed });
    await click(page, '#action');
    if (await isWanted(page)) return { page, errors };
    await page.close();
  }
  throw new Error('No such deal');
}
const canDraw = (page) => page.isEnabled('#stock');
const canTake = (page) => page.isEnabled('#discard-pile');

/** Selects a meld in the hand, if there is one. */
async function selectMeld(page) {
  const names = await hand(page);
  const parse = (name) => name.split(' of ');
  const order = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
  const groups = names.flatMap((name) => {
    const [rank, suit] = parse(name);
    const next = (n) => names.indexOf(`${order[order.indexOf(rank) + n]} of ${suit}`);
    return [
      names.flatMap((other, i) => (parse(other)[0] === rank ? [i] : [])).slice(0, 3),
      [names.indexOf(name), next(1), next(2)],
    ];
  });
  const group = groups.find((indices) => indices.length === 3 && !indices.includes(-1));
  if (!group) return false;
  for (const i of group) await page.click(`#player button >> nth=${i}`);
  return true;
}

/** Takes one turn, or answers a call of Draw. */
async function takeTurn(page, check = () => {}) {
  if (await page.isVisible('#fold')) return click(page, '#fold');
  if (await canDraw(page)) await click(page, '#stock');
  await check();
  if (await selectMeld(page)) {
    await check();
    await click(page, '#meld');
    await check();
  }
  if (await isOver(page)) return undefined;
  await page.click('#player button >> nth=0');
  return click(page, '#discard');
}
async function playOut(page, check = () => {}) {
  while (!await isOver(page)) {
    await check();
    await takeTurn(page, check);
  }
}

test('dealing fills the side pot and hides the rivals\' cards', async (t) => {
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#pot'), 'Pot $0');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  await click(page, '#action');
  assert.equal(await page.innerText('#pot'), 'Pot $30');
  assert.match(await page.innerText('#player-label'), /^You: \$90 · \d+ points$/);
  assert.ok((await hand(page)).length >= 12);
  for (const rival of ['right', 'left']) {
    const cards = await labels(page, `#${rival}-hand`);
    assert.ok(cards.length > 0 && cards.every((label) => label === 'face down'));
    assert.match(await page.innerText(`#${rival}-label`), /^[A-Z][a-z]+: \$90 · \d+ cards$/);
  }
  assert.deepEqual(errors, []);
});

test('rivals have two different names, which vary between games', async (t) => {
  const seen = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    const { page } = await openGame(t, { seed });
    const names = await rivalNames(page);
    assert.notEqual(names[0], names[1]);
    names.forEach((name) => seen.add(name));
    await page.close();
  }
  assert.ok(seen.size > 5, `saw only ${[...seen]}`);
});

test('a turn is a draw, then a discard', async (t) => {
  const { page } = await dealWhere(t, canDraw);
  const before = await hand(page);
  assert.equal(await page.isDisabled('#discard'), true);
  await page.click('#stock');
  const after = await hand(page);
  assert.equal(after.length, before.length + 1);
  assert.equal(await page.locator('#player .changed').count(), 1, 'marks the new card');
  assert.equal(await page.isDisabled('#stock'), true);
  const card = page.locator('#player button').first();
  await card.click();
  assert.equal(await card.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.isEnabled('#discard'), true);
  await page.locator('#player button').nth(1).click();
  assert.equal(await page.isDisabled('#discard'), true, 'only one card can be discarded');
  await page.locator('#player button').nth(1).click();
  await click(page, '#discard');
  assert.equal((await hand(page)).includes(after[0]), false);
});

test('the discard is taken into a meld on the table', async (t) => {
  const { page } = await dealWhere(t, canTake);
  const [card] = await labels(page, '#piles .discards');
  const before = (await hand(page)).length;
  await page.click('#discard-pile');
  if (await page.locator('#player-melds .meld').count() === 0) {
    assert.match(await page.innerText('#status'), /^Select the cards to make a bahay/);
    return;
  }
  assert.ok((await labels(page, '#player-melds')).includes(card));
  assert.ok((await hand(page)).length <= before - 2);
});

test('a meld is laid on the table, and a card can be laid off on it', async (t) => {
  const { page } = await dealWhere(t, async (p) => {
    if (await canDraw(p)) await p.click('#stock');
    return selectMeld(p);
  });
  const before = (await hand(page)).length;
  await page.click('#meld');
  assert.equal(await page.locator('#player-melds .meld').count(), 1);
  assert.equal((await labels(page, '#player-melds')).length, 3);
  assert.equal((await hand(page)).length, before - 3);
  assert.equal(await page.isDisabled('#player-melds .meld'), true, 'nothing is selected');
});

test('cards are laid off by selecting them, then a meld', async (t) => {
  for (let seed = 1; seed < 40; seed++) {
    const { page } = await openGame(t, { seed });
    await click(page, '#action');
    while (!await isOver(page)) {
      if (await canDraw(page)) await click(page, '#stock');
      if (await page.isVisible('#discard')) for (const card of await page.locator('#player button:visible').all()) {
        await card.click();
        const target = page.locator('.meld:enabled').first();
        if (await target.count() > 0) {
          const size = (await hand(page)).length;
          const melded = await page.locator('.melds .card').count();
          await target.click();
          assert.equal((await hand(page)).length, size - 1);
          assert.equal(await page.locator('.melds .card').count(), melded + 1);
          return;
        }
        await card.click();
      }
      await takeTurn(page);
    }
    await page.close();
  }
  assert.fail('never laid off');
});

test('actions have their Philippine names', async (t) => {
  const { page } = await dealWhere(t, async (p) => {
    if (await canDraw(p)) await p.click('#stock');
    return selectMeld(p);
  });
  assert.equal(await page.innerText('#meld'), 'Bahay');
  assert.match(await page.innerText('#status'), /Lay a bahay, sapaw, or select a card to discard\.$/);
  await page.click('#meld');
  assert.match(await page.locator('#player-melds .meld').getAttribute('aria-label'), /^Your bahay: /);
  const words = async () => (await page.locator('body').textContent()).match(/\b(meld|lay(s|ing)? off|laid off|burned)\w*/gi) ?? [];
  assert.deepEqual(await words(), ['melds', 'lay off', 'burned'], 'only the rules explain the English names');
});

test('sorting switches between ranks and suits', async (t) => {
  const { page } = await openGame(t);
  await click(page, '#action');
  const suits = async () => (await hand(page)).map((name) => name.split(' of ')[1]);
  const changes = (all) => all.filter((suit, i) => i > 0 && suit !== all[i - 1]).length;
  const byRank = await hand(page);
  assert.ok(changes(await suits()) > 3);
  await page.click('#sort');
  assert.ok(changes(await suits()) <= 3);
  assert.deepEqual((await hand(page)).sort(), byRank.toSorted());
  await page.click('#sort');
  assert.deepEqual(await hand(page), byRank);
});

test('the end of a hand shows every card and pays the winner', async (t) => {
  const { page, errors } = await openGame(t);
  await click(page, '#action');
  await playOut(page);
  assert.match(await page.innerText('#status'), /wins?\b|nobody had opened/);
  assert.equal((await labels(page, '.row')).includes('face down'), false);
  assert.match(await page.innerText('#right-label'), /^[A-Z][a-z]+: \$\d+ \([+−]\$\d+\)/);
  assert.equal(await page.innerText('#action'), 'Next hand');
  await click(page, '#action');
  assert.ok((await labels(page, '#right-hand')).every((label) => label === 'face down'));
  assert.deepEqual(errors, []);
});

test('the game ends when a player is out of money, and a new one starts at $100', { timeout: 60000 }, async (t) => {
  const { page, errors } = await openGame(t);
  const names = await rivalNames(page);
  while (await page.innerText('#action') !== 'New game') {
    await click(page, '#action');
    await playOut(page);
  }
  assert.deepEqual(await rivalNames(page), names, 'rivals stay for the whole game');
  assert.match(await page.innerText('#status'), /Out of money: /);
  const money = await Promise.all(['player', 'right', 'left'].map(async (id) => Number((await page.innerText(`#${id}-label`)).match(/\$(\d+)/)[1])));
  assert.ok(money.includes(0));
  await click(page, '#action');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#action'), 'Deal');
  assert.notDeepEqual(await rivalNames(page), names);
  assert.deepEqual(errors, []);
});

for (const viewport of VIEWPORTS) {
  test(`every step of a hand fits at ${viewport.join('x')}`, async (t) => {
    const { page, errors } = await openGame(t, { viewport });
    const check = () => assertFits(page, viewport, APART);
    await check();
    await click(page, '#action');
    await playOut(page, check);
    await check();
    // The longest texts and widest rows.
    await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      $('right-label').textContent = 'Reynaldo: $125 (−$45) · 104 points · sunog';
      $('left-label').textContent = 'Teresita: $125 (−$45) · 104 points · sunog';
      $('status').textContent = 'You called Draw. You win with 14 points. Win the next hand to take the $120 side pot.';
      const card = '<span class="card filled"></span>';
      const melds = [3, 4, 5, 4].map((n) => `<button class="meld fan">${card.repeat(n)}</button>`).join('');
      for (const id of ['right', 'left', 'player']) $(`${id}-melds`).innerHTML = melds;
    });
    await check();
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'Lay a bahay, sapaw, or select a card to discard.';
      document.getElementById('action').hidden = true;
      for (const id of ['playing', 'sort', 'meld', 'discard', 'tongit']) document.getElementById(id).hidden = false;
      for (const id of ['fold', 'challenge', 'call-draw']) document.getElementById(id).hidden = true;
    });
    await check();
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'Teresita discards the queen of diamonds. Draw, or select cards to make a bahay with it, then tap it.';
      for (const id of ['meld', 'discard', 'tongit']) document.getElementById(id).hidden = true;
      document.getElementById('call-draw').hidden = false;
    });
    await check();
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'The stock ran out. Reynaldo wins $105 with 14 points, with the $120 side pot. Out of money: You and Teresita. Most money: Reynaldo.';
      document.getElementById('playing').hidden = true;
      document.getElementById('action').hidden = false;
      document.getElementById('action').textContent = 'New game';
    });
    await check();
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
  assert.equal(assets.length, 9);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
