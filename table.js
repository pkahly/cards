/** The page of a game played on a table of piles: showing the cards, and moving them by tapping or dragging. */
import { cardName, makeDeck, SUIT_NAMES, SUITS } from './deck.js';
import { $, pause, preloadCards, showCard, warnBeforeLeaving } from './page.js';

const FINISH_PAUSE_MS = 80;
const DRAG_THRESHOLD_PX = 6;
/** Space a face-down card takes in a column, relative to a face-up card. */
const DOWN_SPACING = 0.4;

/** The game's rules module, and its options from `startTable`. */
let rules;
let fanOf;
let onRender;
let onNewGame;

let game;
let piles = [];
/**
 * A card's place: its pile, and its position there.
 * @typedef {{ pile: any, index: number }} Place
 * @typedef {{ from: Place, pointerId: number, x: number, y: number, dragged: HTMLElement[] | null, done: boolean }} Press
 */

/** @type {Place | null} */
let selected = null;
let finishing = false;
/**
 * The pointer's current press: where it started, the card's position, and the elements being dragged.
 * @type {Press | null}
 */
let press = null;

function makeButton(className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  return button;
}

const cards = new Map(makeDeck().map((card) => {
  const button = makeButton('card');
  button.dataset.card = card;
  return [card, button];
}));
const buttonOf = (card) => /** @type {HTMLButtonElement} */ (cards.get(card));

/** Each pile has a button for its empty space, beneath its cards. */
function makePile(parent, name, label) {
  const element = document.createElement('div');
  const base = makeButton('card empty');
  element.className = 'pile';
  element.dataset.pile = name;
  if (SUITS.includes(name)) base.dataset.suit = name;
  base.setAttribute('aria-label', `${label}: empty`);
  element.append(base);
  parent.append(element);
  return { name, label, element, base };
}
const pileNamed = (name) => piles.find((pile) => String(pile.name) === name);

/** Spaces the cards in a column, which CSS squeezes to fit the height. */
export function layOut(element, slots) {
  let position = 0;
  [...element.querySelectorAll('[data-card]')].forEach((card, i) => {
    card.style.setProperty('--position', position);
    if (i < slots.length - 1) position += slots[i].up ? 1 : DOWN_SPACING;
  });
  element.style.setProperty('--length', Math.max(1, position));
}

function renderPile({ name, label, element, base }) {
  const slots = game.piles[name];
  const isColumn = rules.COLUMNS.includes(name);
  const fanned = fanOf(name, game);
  // Outside the columns, one card beneath the visible ones is enough to show when dragging.
  const first = isColumn ? 0 : Math.max(0, slots.length - fanned - 1);
  const shown = slots.slice(first);
  element.replaceChildren(base, ...shown.map(({ card }) => buttonOf(card)));
  shown.forEach(({ card, up }, i) => {
    const enabled = rules.isMovable(game, { pile: name, index: first + i });
    showCard(buttonOf(card), { card, up, label, enabled });
    if (!isColumn) buttonOf(card).style.setProperty('--position', String(Math.max(0, i - Math.max(0, shown.length - fanned))));
  });
  if (isColumn) layOut(element, slots);
}

const targetsOf = (from) => piles.filter(({ name }) => rules.canMove(game, from, name));

/** Marks the selected cards and the piles they can move to. */
function markSelection() {
  const run = selected ? game.piles[selected.pile].slice(selected.index).map(({ card }) => card) : [];
  for (const [card, button] of cards) {
    button.classList.toggle('selected', run.includes(card));
    button.setAttribute('aria-pressed', run.includes(card));
  }
  const targets = selected ? targetsOf(selected) : [];
  for (const { element } of piles) {
    for (const button of element.children) {
      button.classList.toggle('target', button === element.lastElementChild
        && targets.some((target) => target.element === element));
    }
  }
}

function statusText() {
  if (rules.isWon(game)) return `You win in ${game.moves} moves!`;
  if (finishing) return 'Finishing…';
  if (selected) {
    const name = cardName(game.piles[selected.pile][selected.index].card);
    return targetsOf(selected).length > 0 ? `Tap where to move the ${name}.` : `The ${name} has nowhere to go.`;
  }
  return 'Drag a card, or tap it and then tap where it goes.';
}

function render() {
  const focused = /** @type {HTMLElement} */ (document.activeElement);
  piles.forEach(renderPile);
  markSelection();
  // Moving an element in the page drops its focus.
  if (focused !== document.activeElement && focused.isConnected) focused.focus({ preventScroll: true });

  onRender(game);

  const won = rules.isWon(game);
  $('moves').textContent = `Moves: ${game.moves}`;
  $('status').textContent = statusText();
  $('undo').disabled = finishing || game.past.length === 0;
  $('new-button').disabled = finishing;
  $('action').hidden = finishing || !(won || rules.canFinish(game));
  $('action').textContent = won ? 'New game' : 'Finish';
  document.querySelector('main').inert = finishing;
}

function select(from) {
  selected = from;
  render();
}

function moveTo(from, to) {
  rules.move(game, from, to);
  select(null);
}

/** Shows a new game, replacing any other. */
export function show(newGame) {
  game = newGame;
  select(null);
}

/** Changes the game with `action`, then shows the result. */
export function act(action) {
  action(game);
  select(null);
}

async function finish() {
  finishing = true;
  select(null);
  while (!rules.isWon(game)) {
    await pause(FINISH_PAUSE_MS);
    rules.finishStep(game);
    render();
  }
  finishing = false;
  render();
}

/** Returns the pile and card position of an element, with index -1 for a pile's empty space. */
function locate(element) {
  const pileElement = element.closest('[data-pile]');
  if (!pileElement) return null;
  const pile = pileNamed(pileElement.dataset.pile).name;
  const card = element.closest('[data-card]')?.dataset.card;
  return { pile, index: game.piles[pile].findIndex((slot) => slot.card === card) };
}

function tap(at) {
  if (selected) {
    const again = selected.pile === at.pile && selected.index === at.index;
    const onFoundation = SUITS.includes(at.pile);
    const to = again || onFoundation
      ? SUITS.find((suit) => rules.canMove(game, selected, suit))
      : at.pile;
    if (to !== undefined && rules.canMove(game, selected, to)) return moveTo(selected, to);
    if (again) return select(null);
  }
  select(rules.isMovable(game, at) ? at : null);
}

/** Converts a distance on the screen to the page's own axes, which CSS may have turned. */
function toPageAxes(x, y) {
  const turn = new DOMMatrix(getComputedStyle(document.body).transform);
  return turn.inverse().transformPoint({ x, y, w: 0 });
}

/** @param {Press} press */
function startDrag(press) {
  const { pile, index } = press.from;
  selected = press.from;
  markSelection();
  const dragged = game.piles[pile].slice(index).map(({ card }) => buttonOf(card));
  press.dragged = dragged;
  for (const element of dragged) element.classList.add('dragging');
  dragged[0].setPointerCapture(press.pointerId);
}

/** Returns the legal pile that a card dragged from a place overlaps most. */
function dropTarget(from, element) {
  const card = element.getBoundingClientRect();
  let best = { area: 0 };
  for (const { name, element } of targetsOf(from)) {
    // A card may be dropped on any foundation, and goes to its own suit's.
    const box = (SUITS.includes(name) ? $('foundations') : element).getBoundingClientRect();
    const width = Math.min(card.right, box.right) - Math.max(card.left, box.left);
    const height = Math.min(card.bottom, box.bottom) - Math.max(card.top, box.top);
    const area = Math.max(0, width) * Math.max(0, height);
    if (area > best.area) best = { name, area };
  }
  return best.name;
}

function endDrag(from, dragged, to) {
  for (const element of dragged) {
    element.classList.remove('dragging');
    element.style.transform = '';
  }
  if (to === undefined) select(null);
  else moveTo(from, to);
}

const main = document.querySelector('main');
main.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  const from = locate(event.target);
  press = from && rules.isMovable(game, from)
    ? { from, pointerId: event.pointerId, x: event.clientX, y: event.clientY, dragged: null, done: false }
    : null;
});
addEventListener('pointermove', (event) => {
  if (event.pointerId !== press?.pointerId || press.done) return;
  const [x, y] = [event.clientX - press.x, event.clientY - press.y];
  if (!press.dragged && Math.hypot(x, y) >= DRAG_THRESHOLD_PX) startDrag(press);
  if (!press.dragged) return;
  const offset = toPageAxes(x, y);
  for (const element of press.dragged) element.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
});
for (const type of /** @type {const} */ (['pointerup', 'pointercancel'])) {
  addEventListener(type, (event) => {
    if (event.pointerId !== press?.pointerId || press.done) return;
    press.done = true;
    const { from, dragged } = press;
    if (dragged) endDrag(from, dragged, type === 'pointerup' ? dropTarget(from, dragged[0]) : undefined);
  });
}
main.addEventListener('click', (event) => {
  // A drag can end with a click, but a keyboard click has no detail.
  if (press?.dragged && event.detail > 0) return;
  const at = locate(event.target);
  if (at) tap(at);
  else if (selected) select(null);
});

$('undo').addEventListener('click', () => act(rules.undo));
$('action').addEventListener('click', () => {
  if (rules.isWon(game)) onNewGame(game);
  else finish();
});
$('new-button').addEventListener('click', () => onNewGame(game));
$('rules-button').addEventListener('click', () => $('rules').showModal());

/**
 * Sets up the page for a game with the given `rules` module, then `show` starts playing.
 * `side` lists the `{ parent, name, label }` of the piles besides the foundations and columns.
 * `fan` gives how many cards show side by side in a pile outside the columns.
 * `onRender` updates the rest of the page, and `onNewGame` responds to the new game buttons.
 */
export function startTable({ side, fan = /** @type {(pile: string, game: any) => number} */ (() => 1), ...options }) {
  fanOf = fan;
  ({ rules, onNewGame, onRender = () => {} } = options);
  piles = [
    ...side.map(({ parent, name, label }) => makePile($(parent), name, label)),
    ...SUITS.map((suit) => makePile($('foundations'), suit, `Foundation of ${SUIT_NAMES[suit]}`)),
    ...rules.COLUMNS.map((column) => makePile($('tableau'), column, `Column ${column + 1}`)),
  ];
  warnBeforeLeaving(() => rules.isActive(game));
  preloadCards();
}
