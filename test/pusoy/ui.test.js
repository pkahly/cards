import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels as labels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';
import { chooseHands } from '../../pusoy/src/ai.js';
import { LOTS, createGame, deal, divide, findNatural, sortHand } from '../../pusoy/src/game.js';
import { compareHands } from '../../hands.js';
import { cardName, makeDeck, seededRng } from '../../deck.js';
import { rivalNames } from '../../rivals.js';

const openGame = tableOpener('pusoy/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, .rival h2, .rival p, .rival .fan, #player-label, .lot p, #player .card, #status, footer button';
/** A seed that deals no naturals. */
const ORDINARY = 3;
const RIVALS = ['right', 'across', 'left'];

const NAMED = new Map(makeDeck().map((card) => [cardName(card), card]));
/** The player's cards in a lot. */
const lotCards = async (page, lot) => (await labels(page, `#${lot}`)).map((name) => NAMED.get(name));
const hand = async (page) => (await Promise.all(LOTS.map((lot) => lotCards(page, lot)))).flat();
const tap = (page, card) => page.click(`#player button[aria-label$=": ${cardName(card)}"]`);
const status = (page) => page.innerText('#status');

/** Swaps cards until each lot holds the given ones. */
async function arrange(page, hands) {
  for (const lot of LOTS) {
    for (const card of hands[lot]) {
      const held = await lotCards(page, lot);
      if (held.includes(card)) continue;
      await tap(page, card);
      await tap(page, held.find((other) => !hands[lot].includes(other)));
    }
  }
}

/** Deals the first seed where `isWanted(cards)` holds for the player's 13 cards. */
async function dealWhere(t, isWanted) {
  for (let seed = 1; seed < 5000; seed++) {
    const rng = seededRng(seed);
    rivalNames(RIVALS.length, rng);
    const game = createGame({ rng });
    deal(game);
    if (!isWanted(game.players[0].cards)) continue;
    const opened = await openGame(t, { seed });
    await opened.page.click('#action');
    assert.deepEqual((await hand(opened.page)).sort(), game.players[0].cards.toSorted());
    return opened;
  }
  throw new Error('No such deal');
}

/** Arranges the hands and shows them. */
async function playHand(page) {
  if (await page.isVisible('#declare')) return page.click('#declare');
  await arrange(page, chooseHands(await hand(page)));
  return page.click('#show');
}

test('dealing gives 13 cards and hides the rivals\' cards', async (t) => {
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#action'), 'Deal');
  await page.click('#action');
  assert.equal(new Set(await hand(page)).size, 13);
  for (const rival of RIVALS) {
    const cards = await labels(page, `#${rival}`);
    assert.equal(cards.length, 13);
    assert.ok(cards.every((label) => label === 'face down'));
  }
  assert.equal(new Set(await page.locator('.rival h2').allInnerTexts()).size, 3);
  assert.deepEqual(errors, []);
});

test('tapping two cards in different hands swaps them', async (t) => {
  const { page } = await openGame(t);
  await page.click('#action');
  const [front, back] = [await lotCards(page, 'front'), await lotCards(page, 'back')];
  await tap(page, front[0]);
  assert.equal(await page.locator('#player [aria-pressed=true]').count(), 1);
  await tap(page, back[1]);
  assert.ok((await lotCards(page, 'front')).includes(back[1]));
  assert.ok((await lotCards(page, 'back')).includes(front[0]));
  assert.equal(await page.locator('#player [aria-pressed=true]').count(), 0);
  assert.equal(await page.locator('#player .changed').count(), 2, 'marks the swapped cards');
});

test('tapping a card again, or another in the same hand, changes the selection', async (t) => {
  const { page } = await openGame(t);
  await page.click('#action');
  const back = await lotCards(page, 'back');
  const selected = () => page.locator('#player [aria-pressed=true]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label').split(': ')[1]));
  await tap(page, back[0]);
  await tap(page, back[2]);
  assert.deepEqual(await selected(), [cardName(back[2])]);
  await tap(page, back[2]);
  assert.deepEqual(await selected(), []);
  assert.deepEqual(await lotCards(page, 'back'), back);
});

test('hands out of order cannot be shown', async (t) => {
  const { page } = await dealWhere(t, (cards) => {
    const { front, middle } = divide(sortHand(cards));
    return compareHands(front, middle) > 0 && !findNatural(cards);
  });
  assert.equal(await page.isDisabled('#show'), true);
  assert.match(await status(page), /^Your front hand beats your middle hand\./);
  assert.equal(await page.locator('.lot.wrong').count(), 1);
  await arrange(page, chooseHands(await hand(page)));
  assert.equal(await page.isEnabled('#show'), true);
  assert.equal(await page.locator('.lot.wrong').count(), 0);
});

test('each hand is named', async (t) => {
  const { page } = await openGame(t);
  await page.click('#action');
  for (const lot of LOTS) assert.match(await page.innerText(`#${lot}-name`), new RegExp(`^${lot}: .+`, 'i'));
});

test('showing the hands reveals every card and settles', async (t) => {
  const { page, errors } = await openGame(t, { seed: ORDINARY });
  await page.click('#action');
  await playHand(page);
  for (const rival of RIVALS) {
    assert.equal((await labels(page, `#${rival}`)).includes('face down'), false);
    assert.match(await page.innerText(`#${rival}`), /\$\d+ \([+−]\$\d+\)\s+(You (win|lose|tie) \d–\d|You win|Dragon|Three (straights|flushes)|Six pairs)/);
  }
  assert.match(await page.innerText('#player-label'), /^You: \$\d+ \([+−]\$\d+\)$/);
  assert.match(await status(page), /You (win \$\d+|lose \$\d+|break even)\./);
  assert.equal(await page.locator('#player button:enabled').count(), 0);
  assert.equal(await page.innerText('#action'), 'Next hand');
  await page.click('#action');
  assert.ok((await labels(page, '.rival')).every((label) => label === 'face down'));
  assert.deepEqual(errors, []);
});

test('the hands you beat are dimmed', async (t) => {
  const { page } = await openGame(t, { seed: ORDINARY });
  await page.click('#action');
  assert.equal(await page.locator('.beaten').count(), 0);
  await playHand(page);
  for (const rival of RIVALS) {
    const match = (await page.innerText(`#${rival}`)).match(/You \w+ (\d)–/);
    assert.equal(await page.locator(`#${rival} .beaten`).count(), Number(match[1]));
  }
});

test('a natural can be declared', async (t) => {
  const { page, errors } = await dealWhere(t, (cards) => findNatural(cards)?.type === 'sixPairs');
  assert.match(await status(page), /^You have six pairs!/);
  assert.equal(await page.innerText('#declare'), 'Declare');
  await page.click('#declare');
  assert.match(await status(page), /You (win|lose) \$\d+\./);
  assert.match(await page.innerText('#player-label'), /six pairs$/);
  for (const match of await page.locator('.match').allInnerTexts()) assert.notEqual(match, '');
  assert.deepEqual(errors, []);
});

test('only a natural can be declared', async (t) => {
  const { page } = await dealWhere(t, (cards) => !findNatural(cards));
  assert.equal(await page.isVisible('#declare'), false);
});

test('the game ends when a player is out of money, and a new one starts at $100', { timeout: 60000 }, async (t) => {
  const { page, errors } = await openGame(t);
  const names = await page.locator('.rival h2').allInnerTexts();
  while (await page.innerText('#action') !== 'New game') {
    await page.click('#action');
    await playHand(page);
  }
  assert.match(await status(page), /Out of money: .+\. Most money: .+\./);
  assert.deepEqual(await page.locator('.rival h2').allInnerTexts(), names);
  await page.click('#action');
  assert.equal(await page.innerText('#player-label'), 'You: $100');
  assert.equal(await page.innerText('#action'), 'Deal');
  assert.notDeepEqual(await page.locator('.rival h2').allInnerTexts(), names);
  assert.deepEqual(errors, []);
});

for (const viewport of VIEWPORTS) {
  test(`every step of a hand fits at ${viewport.join('x')}`, async (t) => {
    const { page, errors } = await openGame(t, { viewport, seed: ORDINARY });
    const check = async () => {
      await assertFits(page, viewport, APART);
      const cut = await page.locator('.rival h2, .rival p, .lot p, h2').evaluateAll((all) =>
        all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      assert.deepEqual(cut, [], 'text fits its space');
    };
    await check();
    await page.click('#action');
    await check();
    await playHand(page);
    await check();
    // The longest texts.
    await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      for (const id of ['right', 'across', 'left']) {
        const [name, money, match] = $(id).querySelectorAll('h2, p');
        name.textContent = 'Reynaldo';
        money.textContent = '$125 (−$195)';
        match.textContent = 'Three straights';
      }
      $('player-label').textContent = 'You: $125 (−$195) · three straights';
      for (const lot of ['middle', 'back']) $(`${lot}-name`).textContent = 'Middle: straight flush to the queen';
      $('front-name').textContent = 'Front: queen high';
      $('status').textContent = 'You lose $195. Out of money: You, Teresita and Reynaldo. Most money: Michael.';
    });
    await check();
    await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      $('status').textContent = 'Your middle hand beats your back hand. Tap two cards to swap them.';
      $('playing').hidden = false;
      $('declare').hidden = false;
      $('action').hidden = true;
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
  assert.equal(assets.length, 11);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
