import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableOpener } from '../table.js';

const openGame = tableOpener('skyjo/');
const VIEWPORTS = [[390, 844], [360, 640], [320, 568], [768, 1024], [1280, 800], [844, 390], [667, 375], [568, 320]];

const reveal = async (page, ...cards) => {
  for (const card of cards) await page.click(`#player button:nth-child(${card})`);
};

test('the player turns over two cards of their choice, then the computer does', async (t) => {
  const { page, errors } = await openGame(t, { seed: 3 });
  assert.equal(await page.locator('.grid .down').count(), 24);
  assert.equal(await page.isDisabled('#stock'), true);
  assert.match(await page.innerText('#status'), /two cards/);
  await reveal(page, 7);
  assert.match(await page.innerText('#status'), /one more/);
  assert.equal(await page.locator('#opponent .down').count(), 12);
  await reveal(page, 12);
  assert.equal(await page.locator('#opponent .down').count(), 10);
  assert.equal(await page.locator('#player .down').count(), 10);
  assert.doesNotMatch(await page.getAttribute('#player button:nth-child(7)', 'aria-label'), /face down/);
  assert.deepEqual(errors, []);
});

for (const [width, height] of VIEWPORTS) {
  test(`every card is on screen and apart at ${width}x${height}`, async (t) => {
    const { page } = await openGame(t, { seed: 2, viewport: [width, height] });
    const boxes = await page.locator('.grid button, #stock, #discard, #difficulty, .scoreboard dd').evaluateAll((all) =>
      all.map((element) => element.getBoundingClientRect().toJSON()));
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.right <= width && a.bottom <= height, `${i} on screen`);
      for (const b of boxes.slice(i + 1)) {
        assert.ok(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y, `${i} overlaps`);
      }
    }
  });
}

test('cards show their numbers, and face-down cards show nothing', async (t) => {
  const { page } = await openGame(t, { seed: 2 });
  await reveal(page, 1, 2);
  const shown = await page.locator('.grid button, #discard').evaluateAll((all) => all.map((element) => ({
    label: element.getAttribute('aria-label').split(': ')[1].replace('minus ', '−'),
    text: getComputedStyle(element, '::before').content.replaceAll('"', ''),
  })));
  assert.equal(shown.filter(({ label }) => label !== 'face down').length, 5);
  for (const { label, text } of shown) assert.equal(text, label === 'face down' ? 'none' : label);
});

test('the longest result fits below the cards on a small phone', async (t) => {
  const { page } = await openGame(t, { seed: 2, viewport: [320, 568] });
  await page.evaluate(() => {
    document.getElementById('status').textContent =
      "Computer wins! Final score: you 118, computer 104. Computer's score doubled.";
    const action = document.getElementById('action');
    action.textContent = 'New game';
    action.hidden = false;
  });
  const [cards, footer] = await Promise.all(['#player', 'footer'].map((id) => page.locator(id).boundingBox()));
  assert.ok(cards.y + cards.height <= footer.y);
  assert.ok(footer.y + footer.height <= 568);
});

test('difficulty starts at hard, and a choice is kept after a reload', async (t) => {
  const { page, errors } = await openGame(t, { seed: 2 });
  assert.equal(await page.getByLabel('Difficulty').inputValue(), 'hard');
  assert.deepEqual(await page.locator('#difficulty option').allInnerTexts(), ['Easy', 'Hard']);
  await page.selectOption('#difficulty', 'easy');
  await page.reload();
  assert.equal(await page.inputValue('#difficulty'), 'easy');
  assert.deepEqual(errors, []);
});

test('an unknown saved difficulty is ignored', async (t) => {
  const { page, errors } = await openGame(t, { seed: 2 });
  await page.evaluate(() => localStorage.setItem('cards.difficulty.skyjo', 'other'));
  await page.reload();
  assert.equal(await page.inputValue('#difficulty'), 'hard');
  assert.deepEqual(errors, []);
});

for (const level of ['easy', 'hard']) {
  test(`the computer takes its turn on ${level}`, async (t) => {
    const { page, errors } = await openGame(t, { seed: 2 });
    await page.selectOption('#difficulty', level);
    await reveal(page, 1, 2);
    await page.click('#stock');
    await page.click('#player button:nth-child(1)');
    await page.waitForSelector('#stock:enabled');
    assert.match(await page.innerText('#status'), /^Computer (kept|discarded|cleared)/);
    assert.deepEqual(errors, []);
  });
}
