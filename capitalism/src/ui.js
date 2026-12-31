import { playTurn } from './ai.js';
import {
  TITLES, canGive, canPass, canPlay, createGame, deal, give, giveCount, isActive, options, pass, play, playName, sortHand,
} from './game.js';
import { rivalNames } from '../../rivals.js';
import { cardName } from '../../deck.js';
import { $, makeCard, pause, plural, preloadCards, rng, showCard, warnBeforeLeaving } from '../../page.js';

const HUMAN = 0;
const RIVALS = TITLES.length - 1;
/** The most cards a player can hold, as President before returning two. */
const MOST = 11;
const PAUSE_MS = 900;
/** The pause for a Scum to read which cards were exchanged. */
const EXCHANGE_PAUSE_MS = 4000;
/** The pause once the player is out. */
const OUT_PAUSE_MS = 400;
const MARKS = { pass: 'Pass', skip: 'Skipped' };

const names = ['You', ...rivalNames(RIVALS, rng)];
const game = createGame({ rng });
const selected = new Set();
const list = new Intl.ListFormat('en-GB');

const isRunning = () => game.phase !== 'deal';
const isMyTurn = () => isRunning() && game.turn === HUMAN;
const isGiving = () => isMyTurn() && game.phase === 'exchange';
const myCards = () => sortHand(game.players[HUMAN].hand);
/** The player's name within a sentence. */
const nameOf = (player) => (player === HUMAN ? 'you' : names[player]);
/** Joins a name and a verb given for the player and for a rival. */
const says = (player, [mine, theirs]) => `${names[player]} ${player === HUMAN ? mine : theirs}`;
const isText = (player) => says(player, ['are', 'is']);
const cardsText = (cards) => list.format(cards.map((card) => `the ${cardName(card)}`));

/** This round's title, or the last round's until there is one. */
const titleOf = ({ place, rank }) => TITLES[place ?? rank ?? -1] ?? '';

const rivalParts = Array.from({ length: RIVALS }, () => {
  const element = $('rival').content.firstElementChild.cloneNode(true);
  $('rivals').append(element);
  return element;
});

const handCards = Array.from({ length: MOST }, (_, index) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.addEventListener('click', () => {
    const card = myCards()[index];
    if (!selected.delete(card)) selected.add(card);
    render();
  });
  return element;
});

function playText(cards) {
  const name = playName(cards);
  if (cards.length > 2) return name;
  return `${/^(ace|8)/.test(name) ? 'an' : 'a'} ${name}`;
}

function actionText({ player, type, cards, clears, skipped, finished }) {
  const effect = clears ? ` and ${player === HUMAN ? 'clear' : 'clears'} the pile`
    : skipped === null || skipped === player ? '' : ` and ${player === HUMAN ? 'skip' : 'skips'} ${nameOf(skipped)}`;
  const move = type === 'pass' ? `${says(player, ['pass', 'passes'])}.` : `${says(player, ['play', 'plays'])} ${playText(cards)}${effect}.`;
  const ends = finished.map((end) => (end.stuck
    ? `${says(end.player, ['have', 'has'])} only twos to lead: ${TITLES[end.place]}.`
    : `${isText(end.player)} out: ${TITLES[end.place]}.`));
  return [move, ...ends].join(' ');
}

/** Says what the player gave away and got back, or got and must return. */
function exchangeText() {
  const given = game.gifts.find(({ from }) => from === HUMAN);
  const got = game.gifts.find(({ to }) => to === HUMAN);
  if (got && isGiving()) return `${names[got.from]} gave you ${cardsText(got.cards)}. Choose ${plural(giveCount(game), 'card')} to give back.`;
  if (given && got) return `You gave ${names[given.to]} ${cardsText(given.cards)} and got ${cardsText(got.cards)}.`;
  return game.phase === 'exchange' ? 'The scums give up their best cards.' : '';
}

function promptText() {
  if (!isMyTurn()) return '';
  if (!game.trick) return 'You lead: play anything but a 2.';
  return options(game).length > 0 ? 'Beat it, match it, or pass.' : 'You can only pass.';
}

function statusText() {
  const { phase, action, turn, players } = game;
  if (phase === 'deal') return action ? `${actionText(action)} ${isText(HUMAN)} ${titleOf(players[HUMAN])}.` : 'Be rid of your cards first to become President.';
  if (phase === 'exchange') return exchangeText();
  const latest = action ? actionText(action) : exchangeText();
  return [latest, promptText()].filter(Boolean).join(' ') || `${names[turn]} leads.`;
}

function countText({ hand, place, mark }) {
  if (game.rounds === 0) return '';
  if (place !== null && isRunning()) return 'Out';
  return `${mark ? `${MARKS[mark]} · ` : ''}${plural(hand.length, 'card')}`;
}

function renderRival(element, player) {
  const { hand } = game.players[player];
  const shown = !isRunning();
  element.setAttribute('aria-label', names[player]);
  element.classList.toggle('turn', isRunning() && game.turn === player);
  element.querySelector('h2').textContent = names[player];
  element.querySelector('.title').textContent = titleOf(game.players[player]);
  element.querySelector('.count').textContent = countText(game.players[player]);
  element.querySelector('.fan').replaceChildren(...(shown ? sortHand(hand) : hand)
    .map((card) => makeCard(card, shown, `${names[player]}'s card`)));
}

/** Shows the play to beat, or the 2 that just cleared the pile. */
function renderTrick() {
  const shown = game.trick ?? (game.action?.clears ? game.action : null);
  $('trick-name').textContent = shown ? `${names[shown.player]}: ${playName(shown.cards)}` : '';
  $('trick').querySelector('.fan').replaceChildren(...(shown?.cards ?? [undefined]).map((card) => makeCard(card, true, 'Last play')));
}

function renderHand() {
  const cards = myCards();
  handCards.forEach((element, index) => {
    const card = cards[index];
    showCard(element, { card, label: `Your card ${index + 1}`, enabled: isMyTurn() });
    element.setAttribute('aria-pressed', String(selected.has(card)));
  });
  // Keeps the elements in place, so that the keyboard focus stays.
  while ($('player').childElementCount > cards.length) $('player').lastElementChild.remove();
  $('player').append(...handCards.slice($('player').childElementCount, cards.length));
}

function render() {
  const { seats, players } = game;
  rivalParts.forEach((element, i) => renderRival(element, seats[(seats.indexOf(HUMAN) + i + 1) % seats.length]));
  renderTrick();
  renderHand();
  const { mark } = players[HUMAN];
  const title = titleOf(players[HUMAN]);
  $('player-label').textContent = `You${title && `: ${title}`}${mark ? ` · ${MARKS[mark]}` : ''}`;
  $('status').textContent = statusText();
  $('playing').hidden = !isRunning();
  $('pass').hidden = isGiving();
  $('pass').disabled = !(isMyTurn() && canPass(game));
  $('play').textContent = isGiving() ? 'Give' : 'Play';
  $('play').disabled = !(isMyTurn() && (canPlay(game, [...selected]) || canGive(game, [...selected])));
  $('action').hidden = isRunning();
  $('action').textContent = game.rounds > 0 ? 'Next round' : 'Deal';
}

function pauseLength() {
  if (game.players[HUMAN].place !== null) return OUT_PAUSE_MS;
  const exchanged = game.phase === 'play' && !game.action && (game.players[HUMAN].rank ?? 0) >= TITLES.indexOf('Scum 1');
  return exchanged ? EXCHANGE_PAUSE_MS : PAUSE_MS;
}

/** Takes the player's action, then plays for the rivals until the player is next. */
async function act(action) {
  action();
  selected.clear();
  render();
  while (isRunning() && !isMyTurn()) {
    await pause(pauseLength());
    playTurn(game);
    render();
  }
}

const onClick = (id, action) => $(id).addEventListener('click', () => act(action));

onClick('play', () => (isGiving() ? give : play)(game, [...selected]));
onClick('pass', () => pass(game));
onClick('action', () => deal(game));
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
