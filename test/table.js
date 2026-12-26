/** Helpers for testing the pages of games made of piles. */
import { before, after } from 'node:test';
import { chromium } from 'playwright';
import { serve } from './site.js';

export const PHONE = { hasTouch: true, isMobile: true };

/** Starts a browser for the test file. Returns a function that opens a game's page. */
export function tableOpener(defaultPath) {
  let browser;
  let site;
  before(async () => { [browser, site] = await Promise.all([chromium.launch(), serve()]); });
  after(async () => {
    await browser?.close();
    site?.close();
  });
  return async (t, { path = defaultPath, seed = 1, viewport: [width, height] = [390, 844], ...options } = {}) => {
    const page = await browser.newPage({ viewport: { width, height }, ...options });
    const errors = [];
    t.after(() => page.close());
    page.setDefaultTimeout(5000);
    page.on('pageerror', (error) => errors.push(error));
    await page.goto(`${site.url}${path}?seed=${seed}&delay=0`);
    return { page, errors };
  };
}

export const pile = (name) => `[data-pile="${name}"]`;
export const cardsIn = (page, name) => page.locator(`${pile(name)} [data-card]`);

/** Taps the exposed strip at the top of a card, which overlapping cards leave uncovered. */
export const tap = (page, card) => page.click(`[data-card="${card}"]`, { position: { x: 8, y: 3 } });
export const tapPile = (page, name) => page.locator(`${pile(name)} button`).last().click();

/** Repeats a move in the browser, or a draw if `action` is null. */
async function repeat(page, { piles }, action) {
  if (!action) return page.click('#stock');
  await tap(page, piles[action.from.pile][action.from.index].card);
  await tapPile(page, action.to);
}

/** Replays a played game's actions, reading the state before each from its undo history. */
export async function replay(page, { game, actions }) {
  const states = [...game.past, game];
  for (const [i, action] of actions.entries()) await repeat(page, states[i], action);
}
