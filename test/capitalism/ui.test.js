import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFits, cardLabels as labels } from '../fits.js';
import { PHONE, tableOpener } from '../table.js';
import { TITLES, canPlay, createGame, deal, sortHand } from '../../capitalism/src/game.js';
import { playTurn } from '../../capitalism/src/ai.js';
import { cardName, makeDeck, seededRng } from '../../deck.js';
import { rivalNames } from '../../rivals.js';

const openGame = tableOpener('capitalism/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];
const APART = 'header, .rival h2, .rival p, .rival .fan, #trick-name, #trick .fan, #player-label, #player .card, #status, footer button';
const RIVALS = 5;
const NAMED = new Map(makeDeck().map((card) => [cardName(card), card]));

const hand = async (page) => (await labels(page, '#player')).map((name) => NAMED.get(name));
const status = (page) => page.innerText('#status');
/** Waits until the player can act or the round is over. */
const ready = (page) => page.waitForSelector('#action:visible, #player button:enabled');
const click = async (page, selector) => {
  await page.click(selector);
  await ready(page);
};
const tap = (page, card) => page.click(`#player button[aria-label$=": ${cardName(card)}"]`);
const texts = (page, selector) => page.locator(selector).allInnerTexts();

/** The game after the first deal with a seed, as the page makes it, with the rivals' names. */
function start(seed) {
  const rng = seededRng(seed);
  const names = ['You', ...rivalNames(RIVALS, rng)];
  const game = createGame({ rng });
  deal(game);
  return { game, names };
}
/** Plays for the rivals until the player is next or a round ends. */
const playRivals = (game) => { while (game.phase !== 'deal' && game.turn !== 0) playTurn(game); };

/** Follows the game on the page beside its own copy, playing for the player as a rival would. */
async function follow(page, game, { until = () => false, check = () => {} } = {}) {
  while (game.phase !== 'deal' && !until(game)) {
    await check();
    const before = game.players[0].hand;
    const giving = game.phase === 'exchange';
    playTurn(game);
    const cards = giving ? game.gifts.at(-1).cards : game.action.cards;
    assert.ok(cards.every((card) => before.includes(card)));
    for (const card of cards) await tap(page, card);
    playRivals(game);
    await click(page, cards.length > 0 ? '#play' : '#pass');
    assert.deepEqual(await hand(page), sortHand(game.players[0].hand));
  }
}

/** Opens the first seed whose second round gives the player one of these titles, at its deal. */
async function openSecondRound(t, ranks) {
  for (let seed = 1; ; seed++) {
    const { game } = start(seed);
    while (game.phase !== 'deal') playTurn(game);
    if (!ranks.includes(game.players[0].rank)) continue;
    const opened = await openGame(t, { seed });
    const copy = start(seed);
    playRivals(copy.game);
    await click(opened.page, '#action');
    await follow(opened.page, copy.game);
    return { ...opened, ...copy };
  }
}

test('dealing gives sorted cards, and hides those of five rivals in turn order', async (t) => {
  const { game, names } = start(1);
  const { page, errors } = await openGame(t);
  assert.equal(await page.innerText('#action'), 'Deal');
  playRivals(game);
  await click(page, '#action');
  assert.deepEqual(await hand(page), sortHand(game.players[0].hand));
  assert.deepEqual(await texts(page, '.rival h2'), names.slice(1));
  assert.equal(await page.locator('.rival').count(), RIVALS);
  assert.ok((await labels(page, '#rivals')).every((label) => label === 'face down'));
  assert.deepEqual((await texts(page, '.rival .count')).map((text) => Number(text.match(/\d+/)[0])),
    game.players.slice(1).map((player) => player.hand.length));
  assert.deepEqual(errors, []);
});

test('only plays that follow the rules are allowed', async (t) => {
  const { game } = start(2);
  const { page } = await openGame(t, { seed: 2 });
  playRivals(game);
  await click(page, '#action');
  assert.equal(await page.isDisabled('#play'), true);
  for (const card of await hand(page)) {
    await tap(page, card);
    assert.equal(await page.isEnabled('#play'), canPlay(game, [card]), card);
    await tap(page, card);
  }
});

test('passing keeps the cards, and clears the selection', async (t) => {
  let seed = 1;
  for (; ; seed++) {
    const { game } = start(seed);
    playRivals(game);
    if (game.trick) break;
  }
  const { page } = await openGame(t, { seed });
  await click(page, '#action');
  const before = await hand(page);
  await tap(page, before[0]);
  await click(page, '#pass');
  assert.deepEqual(await hand(page), before);
  assert.equal(await page.locator('#player [aria-pressed=true]').count(), 0);
});

test('a lone 2 cannot lead, and the status says when the player leads', async (t) => {
  for (let seed = 1; ; seed++) {
    const { game } = start(seed);
    if (game.turn !== 0 || !game.players[0].hand.some(([rank]) => rank === '2')) continue;
    const { page } = await openGame(t, { seed });
    await click(page, '#action');
    assert.match(await status(page), /You lead: play anything but a 2\.$/);
    assert.equal(await page.isDisabled('#pass'), true);
    await tap(page, game.players[0].hand.find(([rank]) => rank === '2'));
    assert.equal(await page.isDisabled('#play'), true);
    return;
  }
});

test('a 2 clears the pile, and the same player leads', async (t) => {
  for (let seed = 1; ; seed++) {
    const { game } = start(seed);
    playRivals(game);
    const two = game.players[0].hand.find(([rank]) => rank === '2');
    if (!game.trick || !two) continue;
    const { page } = await openGame(t, { seed });
    await click(page, '#action');
    await tap(page, two);
    await click(page, '#play');
    assert.deepEqual(await labels(page, '#trick'), [cardName(two)]);
    assert.match(await status(page), /You play a 2 and clear the pile\. You lead/);
    return;
  }
});

test('the end of a round gives everyone a title and seats them by it', async (t) => {
  const { page, errors, game, names } = await openSecondRound(t, [0, 1, 2, 3, 4, 5]);
  const ranks = game.players.map(({ rank }) => TITLES[rank]);
  assert.equal(await page.innerText('#player-label'), `You: ${ranks[0]}`);
  assert.equal(await page.innerText('#action'), 'Next round');
  assert.match(await status(page), new RegExp(`You are ${ranks[0]}\\.$`));
  playRivals((deal(game), game));
  await click(page, '#action');
  const order = Array.from({ length: RIVALS }, (_, i) => game.seats[(game.seats.indexOf(0) + i + 1) % 6]);
  assert.deepEqual(await texts(page, '.rival h2'), order.map((player) => names[player]));
  assert.deepEqual(errors, []);
});

for (const [rank, count] of [[0, 2], [1, 1]]) test(`the ${TITLES[rank]} chooses ${count} to give back`, async (t) => {
  const { page, game, names } = await openSecondRound(t, [rank]);
  deal(game);
  playRivals(game);
  await click(page, '#action');
  assert.equal(await page.innerText('#play'), 'Give');
  assert.equal(await page.isVisible('#pass'), false);
  const giver = game.players.findIndex((player) => player.rank === 5 - rank);
  assert.match(await status(page), new RegExp(`^${names[giver]} gave you .+\\. Choose ${count} cards? to give back\\.$`));
  await follow(page, game, { until: ({ phase }) => phase === 'play' });
  assert.equal(await page.innerText('#play'), 'Play');
});

test('a Scum sees what was exchanged', async (t) => {
  const { page, game, names } = await openSecondRound(t, [5]);
  deal(game);
  const president = names[game.players.findIndex(({ rank }) => rank === 0)];
  await page.evaluate(() => {
    window.seen = [];
    new MutationObserver(() => window.seen.push(document.getElementById('status').textContent))
      .observe(document.getElementById('status'), { childList: true });
  });
  await click(page, '#action');
  const seen = await page.evaluate(() => window.seen);
  assert.ok(seen.some((text) => new RegExp(`^You gave ${president} .+ and got .+\\.`).test(text)), seen.join('\n'));
});

for (const viewport of VIEWPORTS) {
  test(`every step of a round fits at ${viewport.join('x')}`, async (t) => {
    const { game } = start(1);
    const { page, errors } = await openGame(t, { viewport });
    const check = async () => {
      await assertFits(page, viewport, APART);
      const clipped = await page.locator('.rival :is(h2, p), #trick-name, #player-label').evaluateAll((all) =>
        all.filter((element) => element.scrollWidth > element.clientWidth).map((element) => element.textContent));
      assert.deepEqual(clipped, []);
    };
    await check();
    playRivals(game);
    await click(page, '#action');
    await follow(page, game, { check });
    await check();
    // The longest texts and widest rows.
    await page.evaluate(() => {
      const card = '<span class="card filled"></span>';
      for (const rival of document.querySelectorAll('.rival')) {
        rival.querySelector('h2').textContent = 'Reynaldo';
        rival.querySelector('.title').textContent = 'Vice President';
        rival.querySelector('.count').textContent = 'Skipped · 9 cards';
        rival.querySelector('.fan').innerHTML = card.repeat(11);
      }
      document.getElementById('player-label').textContent = 'You: Vice President · Skipped';
      document.getElementById('trick-name').textContent = 'Reynaldo: three queens';
      document.querySelector('#trick .fan').innerHTML = card.repeat(4);
      document.getElementById('player').innerHTML = '<button class="card filled"></button>'.repeat(11);
      document.getElementById('status').textContent = 'Reynaldo plays three queens and skips Teresita. Reynaldo is out: Vice President. You can only pass.';
      document.getElementById('action').hidden = true;
      document.getElementById('playing').hidden = false;
      document.getElementById('pass').hidden = false;
    });
    await check();
    await page.evaluate(() => {
      document.getElementById('status').textContent = 'Reynaldo gave you the 10 of diamonds and the queen of diamonds. Choose 2 cards to give back.';
      document.getElementById('pass').hidden = true;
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
  assert.equal(assets.length, 10);
  for (const url of assets) assert.match(url, /\?v=\w+$/);
});
