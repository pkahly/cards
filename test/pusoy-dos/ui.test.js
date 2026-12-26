import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels as labels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';
import { canPlay, createGame, deal, options, sortHand } from '../../pusoy-dos/src/game.js';
import { cardName, makeDeck, seededRng } from '../../deck.js';
import { rivalNames } from '../../rivals.js';

const openGame = tableOpener('pusoy-dos/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, .rival h2, .rival p, .rival .fan, #trick-name, #trick .fan, #player-label, #player .card, #status, footer button';
const RIVALS = ['right', 'across', 'left'];
const NAMED = new Map(makeDeck().map((card) => [cardName(card), card]));

const hand = async (page) => (await labels(page, '#player')).map((name) => NAMED.get(name));
const trick = async (page) => (await labels(page, '#trick')).filter((name) => NAMED.has(name)).map((name) => NAMED.get(name));
const status = (page) => page.innerText('#status');
const isOver = (page) => page.isVisible('#action');
/** Waits until the player can act or the hand is over. */
const ready = (page) => page.waitForSelector('#action:visible, #player button:enabled');
const click = async (page, selector) => {
  await page.click(selector);
  await ready(page);
};
const tap = (page, card) => page.click(`#player button[aria-label$=": ${cardName(card)}"]`);

/** The game after the deal with a seed, as the page makes it. */
function dealt(seed) {
  const rng = seededRng(seed);
  rivalNames(RIVALS.length, rng);
  const game = createGame({ rng });
  deal(game);
  return game;
}

/** Deals the first seed where the player leads, or a rival does. */
async function dealWhere(t, playerLeads) {
  let seed = 1;
  while ((dealt(seed).turn === 0) !== playerLeads) seed++;
  const opened = await openGame(t, { seed });
  await click(opened.page, '#action');
  return { ...opened, game: dealt(seed) };
}

/** What the player can play, from the cards on the page. */
async function choices(page) {
  const [cards, last] = [await hand(page), await trick(page)];
  const leads = await page.isDisabled('#pass');
  return options({ players: [{ hand: cards }], turn: 0, opening: leads && cards.includes('3C'), trick: leads ? null : { cards: last } });
}

/** Plays the longest and lowest cards possible, or passes. */
async function takeTurn(page) {
  const [cards] = (await choices(page)).sort((a, b) => b.length - a.length);
  if (!cards) return click(page, '#pass');
  for (const card of cards) await tap(page, card);
  return click(page, '#play');
}
async function playOut(page, { check = () => {}, turn = takeTurn } = {}) {
  while (!await isOver(page)) {
    await check();
    await turn(page);
  }
}
/** Plays only when leading, to lose quickly. */
const passTurn = async (page) => (await page.isEnabled('#pass') ? click(page, '#pass') : takeTurn(page));

test('dealing gives 13 sorted cards and hides the rivals\' cards', async (t) => {
  const { page, errors, game } = await dealWhere(t, true);
  assert.deepEqual(await hand(page), sortHand(game.players[0].hand));
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  for (const rival of RIVALS) {
    assert.deepEqual(await labels(page, `#${rival}`), Array(13).fill('face down'));
    assert.match(await page.innerText(`#${rival}-name`), /^[A-Z][a-z]+$/);
    assert.equal(await page.innerText(`#${rival} .amount`), '$100');
    assert.equal(await page.innerText(`#${rival} .count`), '13 cards');
  }
  assert.deepEqual(errors, []);
});

test('the opening play includes the 3 of clubs', async (t) => {
  const { page } = await dealWhere(t, true);
  assert.match(await status(page), /3 of clubs/);
  assert.equal(await page.isDisabled('#pass'), true);
  assert.equal(await page.isDisabled('#play'), true);
  const other = (await hand(page)).find(([rank]) => rank !== '3');
  await tap(page, other);
  assert.equal(await page.isDisabled('#play'), true);
  await tap(page, other);
  await tap(page, '3C');
  assert.equal(await page.locator('#player [aria-pressed=true]').count(), 1);
  await page.click('#play');
  assert.equal((await hand(page)).includes('3C'), false);
  await ready(page);
});

test('a rival with the 3 of clubs plays first', async (t) => {
  const { page } = await dealWhere(t, false);
  assert.ok((await trick(page)).length > 0);
  assert.match(await page.innerText('#trick-name'), /^[A-Z][a-z]+: /);
  assert.equal(await page.isEnabled('#pass'), true);
});

test('only plays that follow the rules are allowed', async (t) => {
  const { page } = await dealWhere(t, false);
  const [cards, last] = [await hand(page), await trick(page)];
  for (const card of cards) {
    await tap(page, card);
    const legal = canPlay({ phase: 'play', players: [{ hand: cards }], turn: 0, opening: false, trick: { cards: last } }, [card]);
    assert.equal(await page.isEnabled('#play'), legal, card);
    await tap(page, card);
  }
});

test('passing keeps the cards, and clears the selection', async (t) => {
  const { page } = await dealWhere(t, false);
  const before = await hand(page);
  await tap(page, before[0]);
  await click(page, '#pass');
  assert.deepEqual(await hand(page), before);
  assert.equal(await page.locator('#player [aria-pressed=true]').count(), 0);
});

test('the status says when no play is possible', async (t) => {
  const { page } = await dealWhere(t, true);
  for (let turns = 0; turns < 200; turns++) {
    if (await isOver(page)) await click(page, '#action');
    else if ((await choices(page)).length === 0) {
      assert.match(await status(page), /You can only pass\.$/);
      return;
    } else await takeTurn(page);
  }
  assert.fail('could always play');
});

test('the end of a hand shows every card and pays the winner', async (t) => {
  const { page, errors } = await openGame(t);
  await click(page, '#action');
  await playOut(page);
  assert.match(await status(page), /^(You win|[A-Z][a-z]+ wins) \$\d+/);
  assert.equal((await labels(page, '#rivals')).includes('face down'), false);
  assert.match(await page.innerText('#player-label'), /^You: \$\d+ \([+−]\$\d+\)$/);
  assert.equal(await page.innerText('#action'), 'Next hand');
  await click(page, '#action');
  assert.equal((await labels(page, '#rivals')).every((label) => label === 'face down'), true);
  assert.deepEqual(errors, []);
});

test('the game ends when a player is out of money, and a new one starts at $100', { timeout: 60000 }, async (t) => {
  const { page, errors } = await openGame(t);
  while (await page.innerText('#action') !== 'New game') {
    await click(page, '#action');
    await playOut(page, { turn: passTurn });
  }
  assert.match(await status(page), /Out of money: /);
  await click(page, '#action');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#action'), 'Deal');
  assert.deepEqual(errors, []);
});

for (const viewport of VIEWPORTS) {
  test(`every step of a hand fits at ${viewport.join('x')}`, async (t) => {
    const { page, errors } = await openGame(t, { viewport });
    const check = async () => {
      await assertFits(page, viewport, APART);
      const clipped = await page.locator('.rival :is(h2, p), #trick-name, #player-label').evaluateAll((all) =>
        all.filter((element) => element.scrollWidth > element.clientWidth).map((element) => element.textContent));
      assert.deepEqual(clipped, []);
    };
    await check();
    await click(page, '#action');
    await playOut(page, { check });
    await check();
    // The longest texts and widest rows.
    await page.evaluate((rivals) => {
      const card = '<span class="card filled"></span>';
      for (const id of rivals) {
        document.getElementById(`${id}-name`).textContent = 'Reynaldo';
        document.querySelector(`#${id} .amount`).textContent = '$125 (−$45)';
        document.querySelector(`#${id} .count`).textContent = 'Pass · 13 cards';
        document.querySelector(`#${id} .hands`).innerHTML = [7, 6].map((n) => `<div class="fan">${card.repeat(n)}</div>`).join('');
      }
      document.getElementById('trick-name').textContent = 'Reynaldo: straight flush to the queen';
      document.querySelector('#trick .fan').innerHTML = card.repeat(5);
      document.getElementById('status').textContent = 'Reynaldo wins $240, with four 2s in the last play. Out of money: You, Teresita and Rogelio. Most money: Reynaldo.';
      document.getElementById('action').textContent = 'New game';
    }, RIVALS);
    await check();
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'Teresita plays a straight flush to the queen. You can only pass.';
      document.getElementById('action').hidden = true;
      document.getElementById('playing').hidden = false;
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
  assert.equal(assets.length, 12);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
