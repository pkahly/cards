import test from 'node:test';
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { read, serve } from './site.js';
import { PHONE } from './table.js';

// In an installed Android app, 100dvh can include the navigation bar that covers the page's end.
for (const file of globSync('{*.css,*/style.css}', { cwd: fileURLToPath(new URL('../', import.meta.url)) })) {
  test(`${file} does not size anything by viewport height units`, () => {
    assert.doesNotMatch(read(file).toString(), /\d[dsl]?v(h|b|min|max)\b/);
  });
}

for (const [game, options] of [['golf', {}], ['solitaire', PHONE], ['freecell', PHONE], ['skyjo', {}], ['blackjack', {}], ['poker', {}], ['pusoy', {}], ['pusoy-dos', {}], ['war', {}], ['capitalism', {}]]) {
  test(`${game} keeps above a navigation bar that covers the viewport's end`, async (t) => {
    const [browser, site] = await Promise.all([chromium.launch(), serve()]);
    t.after(() => { site.close(); return browser.close(); });
    const page = await browser.newPage({ viewport: { width: 412, height: 884 }, ...options });
    await page.goto(`${site.url}${game}/`);
    await page.addStyleTag({ content: 'html { height: 827px; }' });
    for (const element of await page.locator('button:visible, h1, footer').all()) {
      const box = await element.boundingBox();
      assert.ok(box.y >= -0.5 && box.y + box.height <= 827.5, await element.evaluate((e) => e.outerHTML));
    }
  });
}
