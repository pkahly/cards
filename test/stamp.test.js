import test from 'node:test';
import assert from 'node:assert/strict';
import { pages, stamp } from '../scripts/stamp.js';
import { read } from './site.js';

test('the landing page and every game are stamped', () => {
  assert.deepEqual(pages(), ['blackjack/index.html', 'capitalism/index.html', 'freecell/index.html', 'golf/index.html', 'index.html', 'poker/index.html', 'pusoy-dos/index.html', 'pusoy/index.html', 'skyjo/index.html', 'solitaire/index.html', 'tongits/index.html', 'war/index.html']);
});

for (const page of pages()) {
  const html = read(page).toString();

  test(`${page} references the current asset version`, () => {
    assert.equal(html, stamp(html), 'Run: npm run stamp');
  });

  test(`every stylesheet and script URL in ${page} is versioned`, () => {
    // Import map keys, which a colon follows, stay unversioned.
    const urls = [...html.matchAll(/"([^"]+\.(css|js)[^"]*)"(?!:)/g)].map(([, url]) => url);
    assert.ok(urls.length > 0);
    for (const url of urls) assert.match(url, /\?v=\w{10}$/);
  });
}
