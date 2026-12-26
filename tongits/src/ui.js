import { playStep } from './ai.js';
import {
  arrange, byRank, callDraw, canCallDraw, canLayOff, canMeld, canTongit, challenge, createGame, deal, discard, drawStock, fold, isActive,
  layOff, meld, takeDiscard, takeOptions, tongit,
} from './game.js';
import { SUITS, cardName, shuffle } from '../../deck.js';
import { $, dollars, pause, preloadCards, rng, showCard, warnBeforeLeaving } from '../../page.js';

const HUMAN = 0;
/** The players in turn order, with the ids of their parts of the page. */
const SEATS = [{ name: 'You', id: 'player' }, { id: 'right' }, { id: 'left' }];
/** The 20 most common first names in the Philippines, by the national ranks on forebears.io. */
const RIVAL_NAMES = [
  'Mary', 'Maria', 'John', 'Jose', 'Mark', 'Michael', 'Joel', 'Romeo', 'Antonio', 'Reynaldo',
  'Jocelyn', 'Rolando', 'Danilo', 'Joseph', 'Richard', 'Rogelio', 'Teresita', 'Eduardo', 'Roberto', 'Maricel',
];
const MAX_HAND = 13;
const PAUSE_MS = 800;

const bySuit = (a, b) => SUITS.indexOf(a[1]) - SUITS.indexOf(b[1]) || byRank(a, b);

/** Starts a game against two rivals with random names. */
function newGame() {
  [SEATS[1].name, SEATS[2].name] = shuffle([...RIVAL_NAMES], rng);
  return createGame({ rng });
}

let game = newGame();
let order = byRank;
/** The card just drawn from the stock. */
let drawn = null;
let hint = '';
const selected = new Set();

const isOver = () => game.phase === 'deal' || game.phase === 'gameOver';
const isMyTurn = () => !isOver() && game.turn === HUMAN;
const sortedHand = () => game.players[HUMAN].hand.toSorted((a, b) => order(a, b) || bySuit(a, b));

const handCards = Array.from({ length: MAX_HAND }, (_, index) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.addEventListener('click', () => {
    const card = sortedHand()[index];
    if (!selected.delete(card)) selected.add(card);
    render();
  });
  return element;
});

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const the = (card) => `the ${cardName(card)}`;
/** Joins a player's name to a verb, given as said of a rival. */
const says = (seat, verb) => `${SEATS[seat].name} ${seat === HUMAN ? verb.replace(/^(\w+?)s\b/, '$1') : verb}`;

const ACTIONS = {
  draw: () => 'draws',
  take: ({ card }) => `takes ${the(card)}`,
  meld: ({ hidden }) => (hidden ? 'lays four of a kind face down' : 'lays a bahay'),
  layOff: ({ cards, owner, player }) => {
    const whose = owner === HUMAN ? 'your' : owner === player ? 'their own' : `${SEATS[owner].name}'s`;
    return `sapaws ${cards.map(the).join(' and ')} on ${whose} bahay`;
  },
  discard: ({ card }) => `discards ${the(card)}`,
  callDraw: () => 'calls Draw',
  fold: () => 'folds',
  challenge: () => 'challenges',
};

function resultText({ type, winner, points, payments, pot }) {
  if (winner === null) return 'The stock ran out, and nobody had opened.';
  const win = `${says(winner, 'wins')} ${dollars(payments[winner] + pot)}`;
  const share = pot > 0 ? `, with the ${dollars(pot)} side pot` : '';
  if (type === 'tongit') return `Tongit! ${win}${share}.`;
  const start = type === 'draw' ? `${SEATS[game.caller].name} called Draw.` : 'The stock ran out.';
  return `${start} ${win} with ${plural(points[winner], 'point')}${share}.`;
}

function gameOverText() {
  const money = game.players.map((player) => player.money);
  const names = (isIncluded) => SEATS.filter((_, seat) => isIncluded(money[seat])).map(({ name }) => name).join(' and ');
  const most = Math.max(...money);
  return `Out of money: ${names((amount) => amount === 0)}. Most money: ${names((amount) => amount === most)}.`;
}

function promptText() {
  const { phase, result, lastWinner, pot } = game;
  if (hint) return hint;
  if (phase === 'gameOver') return `${resultText(result)} ${gameOverText()}`;
  if (phase === 'deal') {
    if (!result) return 'Each player puts $10 in the side pot.';
    return `${resultText(result)}${lastWinner === HUMAN && pot > 0 ? ` Win again to take the ${dollars(pot)} side pot.` : ''}`;
  }
  if (phase === 'respond') return 'Fold, or challenge?';
  if (phase === 'play') return 'Lay a bahay, sapaw, or select a card to discard.';
  const options = takeOptions(game).length;
  if (options === 0) return 'Your turn: tap the stock to draw.';
  return options === 1 ? 'Draw, or tap it to make a bahay.' : 'Draw, or select cards to make a bahay with it, then tap it.';
}

function statusText() {
  const { action } = game;
  const rivalAction = !isOver() && action && action.player !== HUMAN ? `${says(action.player, ACTIONS[action.type](action))}.` : '';
  if (!isMyTurn() && !isOver()) return rivalAction || `${SEATS[game.turn].name}'s turn.`;
  return hint || `${rivalAction} ${promptText()}`.trim();
}

function labelText(seat) {
  const { money, hand, melds } = game.players[seat];
  const { result } = game;
  const parts = [`${SEATS[seat].name}: ${dollars(money)}`];
  if (result) {
    const change = result.payments[seat] + (seat === result.winner ? result.pot : 0);
    parts[0] += ` (${change < 0 ? '−' : '+'}${dollars(Math.abs(change))})`;
  }
  if (game.hands > 0) parts.push(seat === HUMAN || result ? plural(arrange(hand).points, 'point') : plural(hand.length, 'card'));
  if (result && melds.length === 0 && seat !== result.winner) parts.push('sunog');
  return parts.join(' · ');
}

function makeCard(card, up, label) {
  const element = document.createElement('span');
  element.setAttribute('role', 'img');
  showCard(element, { card, up, label });
  return element;
}

function makeMeld(target, seat) {
  const element = document.createElement('button');
  const up = !target.hidden || seat === HUMAN || isOver();
  element.append(...target.cards.map((card) => makeCard(card, up, 'Bahay')));
  element.type = 'button';
  element.className = 'meld fan';
  element.classList.toggle('secret', target.hidden && up);
  const contents = up ? target.cards.map(cardName).join(', ') : 'four of a kind, face down';
  element.setAttribute('aria-label', `${seat === HUMAN ? 'Your' : `${SEATS[seat].name}'s`} bahay: ${contents}`);
  element.disabled = !isMyTurn() || !canLayOff(game, [...selected], target);
  element.addEventListener('click', () => act(() => layOff(game, [...selected], target)));
  return element;
}

function renderRivalHand({ name, id }, { hand }) {
  const { melds, loose } = arrange(hand);
  const cards = isOver() ? [...melds.flat(), ...loose.toSorted(byRank)] : hand;
  $(`${id}-hand`).replaceChildren(...cards.map((card) => makeCard(card, isOver(), `${name}'s card`)));
}

function renderHand() {
  const cards = sortedHand();
  const enabled = isMyTurn() && game.phase !== 'respond';
  handCards.forEach((element, index) => {
    const card = cards[index];
    showCard(element, { card, label: `Your card ${index + 1}`, enabled, highlight: Boolean(card) && card === drawn });
    element.setAttribute('aria-pressed', selected.has(card));
  });
  // Keeps the elements in place, so that the keyboard focus stays.
  while ($('player').childElementCount > cards.length) $('player').lastElementChild.remove();
  $('player').append(...handCards.slice($('player').childElementCount, cards.length));
}

function render() {
  const { phase, players, stock, discards, pot } = game;
  const myTurn = isMyTurn();
  const [drawing, playing, responding] = ['draw', 'play', 'respond'].map((name) => myTurn && phase === name);
  const cards = [...selected];

  SEATS.forEach((seat, index) => {
    $(`${seat.id}-label`).textContent = labelText(index);
    $(`${seat.id}-melds`).replaceChildren(...players[index].melds.map((target) => makeMeld(target, index)));
    if (index !== HUMAN) renderRivalHand(seat, players[index]);
  });
  renderHand();
  $('pot').textContent = `Pot ${dollars(pot)}`;
  $('status').textContent = statusText();
  showCard($('stock'), { card: stock.at(-1), up: false, label: `Stock of ${plural(stock.length, 'card')}`, enabled: drawing });
  $('stock-count').textContent = stock.length || '';
  showCard($('discard-pile'), { card: discards.at(-1), label: 'Discard', enabled: drawing && takeOptions(game).length > 0 });

  $('playing').hidden = isOver();
  $('call-draw').hidden = !(drawing && canCallDraw(game));
  for (const id of ['meld', 'discard']) $(id).hidden = !playing;
  $('meld').disabled = !canMeld(game, cards);
  $('discard').disabled = cards.length !== 1;
  $('tongit').hidden = !(playing && canTongit(game));
  for (const id of ['fold', 'challenge']) $(id).hidden = !responding;
  $('action').hidden = !isOver();
  $('action').textContent = phase === 'gameOver' ? 'New game' : game.result ? 'Next hand' : 'Deal';
}

/** Takes the player's action, then plays for the rivals until the player is next. */
async function act(action) {
  drawn = null;
  hint = '';
  action();
  if (!hint) selected.clear();
  render();
  while (!isOver() && !isMyTurn()) {
    await pause(PAUSE_MS);
    playStep(game);
    render();
  }
}

/** Takes the discard with the selected cards, or with the only cards that fit it if none are selected. */
function take() {
  const options = takeOptions(game);
  const matches = options.filter((cards) => cards.length === selected.size && cards.every((card) => selected.has(card)));
  const [cards] = selected.size === 0 && options.length === 1 ? options : matches;
  if (cards) takeDiscard(game, cards);
  else hint = `Select the cards to make a bahay with ${the(game.discards.at(-1))}, then tap it.`;
}

const onClick = (id, action) => $(id).addEventListener('click', () => act(action));

onClick('stock', () => {
  drawStock(game);
  drawn = game.players[HUMAN].hand.at(-1);
});
onClick('discard-pile', take);
onClick('call-draw', () => callDraw(game));
onClick('meld', () => meld(game, [...selected]));
onClick('discard', () => discard(game, [...selected][0]));
onClick('tongit', () => tongit(game));
onClick('fold', () => fold(game));
onClick('challenge', () => challenge(game));
onClick('action', () => {
  if (game.phase === 'gameOver') game = newGame();
  else deal(game);
});
$('sort').addEventListener('click', () => {
  order = order === byRank ? bySuit : byRank;
  render();
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
