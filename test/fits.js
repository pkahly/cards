/** Helpers for testing the pages of games played for money. */
import assert from 'node:assert/strict';

/** Reads what the cards inside an element show. */
export const cardLabels = (page, selector) => page.locator(`${selector} .card`).evaluateAll((cards) =>
  cards.map((card) => card.getAttribute('aria-label').split(': ')[1]));

/** Asserts that visible elements are on screen, and that those matching `apart` do not overlap each other. */
export async function assertFits(page, [width, height], apart) {
  const boxes = (selector) => page.locator(selector).filter({ visible: true }).evaluateAll((all) =>
    all.map((element) => ({ ...element.getBoundingClientRect().toJSON(), html: element.outerHTML.slice(0, 80) })));
  for (const { x, y, right, bottom, html } of await boxes('.card, button, h1, h2, header span, #status')) {
    assert.ok(x >= -0.5 && y >= -0.5 && right <= width + 0.5 && bottom <= height + 0.5, `${html} on screen`);
  }
  const separate = await boxes(apart);
  for (const [i, a] of separate.entries()) for (const b of separate.slice(i + 1)) {
    assert.ok(a.right <= b.x + 0.5 || b.right <= a.x + 0.5 || a.bottom <= b.y + 0.5 || b.bottom <= a.y + 0.5, `${a.html} overlaps ${b.html}`);
  }
}
