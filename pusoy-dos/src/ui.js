import { playTurn } from './ai.js';
import { canPass, canPlay, createGame, deal, isActive, options, pass, play, playName, sortHand } from './game.js';
import { gameOverText, rivalNames } from '../../rivals.js';
import {
  $, dollars, makeCard, moneyText, pause, plural, preloadCards, rng, showCard, warnBeforeLeaving,
} from '../../page.js';

const HUMAN = 0;
/** The players in turn order, with the ids of the rivals' parts of the page. */
const SEATS = [{ name: 'You' }, { id: 'right' }, { id: 'across' }, { id: 'left' }];
const RIVALS = SEATS.slice(1);
const DEALT = 13;
/** The most cards in each row of a rival's hand. */
const ROW = 7;
const PAUSE_MS = 900;

/** Starts a game against rivals with random names. */
function newGame() {
  rivalNames(RIVALS.length, rng).forEach((name, i) => { RIVALS[i].name = name; });
  return createGame({ rng });
}

let game = newGame();
const selected = new Set();

const isPlaying = () => game.phase === 'play';
const isMyTurn = () => isPlaying() && game.turn === HUMAN;
const myCards = () => sortHand(game.players[HUMAN].hand);
const moneyOf = (seat) => moneyText(game.players[seat].money, game.result?.payments[seat]);

const handCards = Array.from({ length: DEALT }, (_, index) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.addEventListener('click', () => {
    const card = myCards()[index];
    if (!selected.delete(card)) selected.add(card);
    render();
  });
  return element;
});

function resultText({ winner, deuces, payments }) {
  const win = `${winner === HUMAN ? 'You win' : `${SEATS[winner].name} wins`} ${dollars(payments[winner])}`;
  return `${win}${deuces > 0 ? `, with ${plural(deuces, '2')} in the last play` : ''}.`;
}

function promptText() {
  if (game.opening) return 'You start: play the 3 of clubs, alone or in a combination.';
  if (!game.trick) return 'You lead: play anything.';
  return options(game).length > 0 ? 'Beat it, or pass.' : 'You can only pass.';
}

function statusText() {
  const { phase, action, result, turn, players } = game;
  if (result && phase === 'gameOver') return `${resultText(result)} ${gameOverText(SEATS.map(({ name }) => name), players.map(({ money }) => money))}`;
  if (phase === 'deal') return result ? resultText(result) : 'The first to play every card wins $5 from each rival.';
  const { name } = SEATS[action && action.player !== HUMAN ? action.player : turn];
  const rivalAction = action && action.player !== HUMAN ? `${name} ${action.type === 'pass' ? 'passes' : 'plays'}.` : '';
  return isMyTurn() ? `${rivalAction} ${promptText()}`.trim() : rivalAction || `${name}'s turn.`;
}

/**
 * @param {{ id?: string, name?: string }} rival
 * @param {number} seat
 */
function renderRival({ id, name }, seat) {
  const { hand } = game.players[seat];
  const shown = !isPlaying();
  const cards = shown ? sortHand(hand) : hand;
  $(`${id}-name`).textContent = name;
  $(id).querySelector('.amount').textContent = moneyOf(seat);
  $(id).querySelector('.count').textContent = game.hands === 0 ? ''
    : `${game.passed.includes(seat) ? 'Pass · ' : ''}${plural(hand.length, 'card')}`;
  $(id).querySelector('.hands').replaceChildren(...[cards.slice(0, ROW), cards.slice(ROW)].map((row) => {
    const fan = document.createElement('div');
    fan.className = 'fan';
    fan.append(...row.map((card) => makeCard(card, shown, `${name}'s card`)));
    return fan;
  }));
}

function renderTrick() {
  const { trick } = game;
  $('trick-name').textContent = trick ? `${SEATS[trick.player].name}: ${playName(trick.cards)}` : '';
  const cards = trick ? sortHand(trick.cards) : [undefined];
  $('trick').querySelector('.fan').replaceChildren(...cards.map((card) => makeCard(card, true, 'Last play')));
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
  RIVALS.forEach((rival, i) => renderRival(rival, i + 1));
  renderTrick();
  renderHand();
  $('player-label').textContent = `You: ${moneyOf(HUMAN)}`;
  $('status').textContent = statusText();
  $('playing').hidden = !isPlaying();
  $('pass').disabled = !(isMyTurn() && canPass(game));
  $('play').disabled = !(isMyTurn() && canPlay(game, [...selected]));
  $('action').hidden = isPlaying();
  $('action').textContent = game.phase === 'gameOver' ? 'New game' : game.result ? 'Next hand' : 'Deal';
}

/** Takes the player's action, then plays for the rivals until the player is next. */
async function act(action) {
  action();
  selected.clear();
  render();
  while (isPlaying() && !isMyTurn()) {
    await pause(PAUSE_MS);
    playTurn(game);
    render();
  }
}

const onClick = (id, action) => $(id).addEventListener('click', () => act(action));

onClick('play', () => play(game, [...selected]));
onClick('pass', () => pass(game));
onClick('action', () => {
  if (game.phase === 'gameOver') game = newGame();
  else deal(game);
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
