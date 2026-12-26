/** Browser helpers shared by every game's page. */
import { cardName, makeDeck, seededRng } from './deck.js';

const params = new URLSearchParams(location.search);
const cardUrl = (name) => `../assets/cards/${name}.svg`;

export const $ = (id) => document.getElementById(id);

export const dollars = (amount) => `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;

export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

/** A player's money, with what they won or lost, if given. */
export const moneyText = (money, change) => (change === undefined
  ? dollars(money) : `${dollars(money)} (${change < 0 ? '−' : '+'}${dollars(Math.abs(change))})`);

/** Random source, fixed by the `seed` URL option. */
export const rng = params.has('seed') ? seededRng(Number(params.get('seed'))) : Math.random;

/** Waits for `ms`, or for the `delay` URL option. */
export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, Number(params.get('delay') ?? ms)));

/** How to name a card and paint a face, `back` or nothing (undefined) on an element. */
export const STANDARD_CARDS = {
  cardName,
  paint(element, face) { element.style.backgroundImage = face ? `url("${cardUrl(face)}")` : ''; },
};

/** Shows a card, its back (`up` false), or an empty space (`card` undefined). */
export function showCard(element, {
  card, up = true, cleared = false, label, enabled = false, highlight = false, cards = STANDARD_CARDS,
}) {
  const down = Boolean(card) && !up;
  element.className = 'card';
  element.classList.toggle('empty', !card);
  element.classList.toggle('filled', Boolean(card));
  element.classList.toggle('down', down);
  element.classList.toggle('cleared', cleared);
  element.classList.toggle('changed', highlight);
  cards.paint(element, down ? 'back' : card);
  const face = cleared ? 'cleared' : !card ? 'empty' : down ? 'face down' : cards.cardName(card);
  element.setAttribute('aria-label', `${label}: ${face}`);
  if (element instanceof HTMLButtonElement) element.disabled = !enabled;
}

/** Makes an element that shows a card, or its back. */
export function makeCard(card, up, label) {
  const element = document.createElement('span');
  element.setAttribute('role', 'img');
  showCard(element, { card, up, label });
  return element;
}

export function preloadCards() {
  for (const name of ['back', ...makeDeck()]) new Image().src = cardUrl(name);
}

/** Asks before leaving the page while `isActive()` is true. */
export function warnBeforeLeaving(isActive) {
  let confirmed = false;
  // iPhones ignore beforeunload, so the games link has its own question.
  $('games').addEventListener('click', (event) => {
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
    if (opensElsewhere || !isActive()) return;
    event.preventDefault();
    $('leave').showModal();
  });
  $('leave').addEventListener('submit', (event) => {
    if (event.submitter.value !== 'leave') return;
    confirmed = true;
    location.assign($('games').href);
  });
  addEventListener('beforeunload', (event) => {
    if (!confirmed && isActive()) event.preventDefault();
  });
  // The browser can restore this page as it was left.
  addEventListener('pageshow', () => { confirmed = false; });
}
