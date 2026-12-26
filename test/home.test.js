import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './site.js';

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

test('choosing Golf opens the game, and its games link returns', async (t) => {
  const { page, problems } = await openHome(t, [390, 844]);
  await page.getByRole('link', { name: 'Golf' }).click();
  await page.waitForURL(`${site.url}golf/`);
  assert.equal(await page.locator('#player button').count(), 6);
  await page.getByRole('link', { name: 'All games' }).click();
  await page.waitForURL(site.url);
  await page.getByRole('heading', { name: 'Choose a game' }).waitFor();
  assert.deepEqual(problems, []);
});

for (const viewport of [[320, 568], [568, 320], [1280, 800]]) {
  test(`the game choice fits at ${viewport.join('x')}`, async (t) => {
    const { page } = await openHome(t, viewport);
    const box = await page.getByRole('link', { name: 'Golf' }).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= viewport[0]);
    assert.ok(box.y >= 0 && box.y + box.height <= viewport[1]);
    assert.ok(box.height >= 44, 'large enough to tap');
  });
}
