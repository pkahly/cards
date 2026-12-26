import { playHands } from './ai.js';
import {
  LOTS, LOT_SIZES, compareLots, createGame, deal, declare, divide, findNatural, isActive, isInOrder, setHands, sortHand,
} from './game.js';
import { compareHands, handName } from '../../hands.js';
import { gameOverText, rivalNames } from '../../rivals.js';
import { $, dollars, makeCard, preloadCards, rng, showCard, warnBeforeLeaving } from '../../page.js';

const HUMAN = 0;
/** The players, with the ids of the rivals' parts of the page. */
const SEATS = [{ name: 'You' }, { id: 'right' }, { id: 'across' }, { id: 'left' }];
const RIVALS = SEATS.slice(1);

/** Starts a game against rivals with random names. */
function newGame() {
  rivalNames(RIVALS.length, rng).forEach((name, i) => { RIVALS[i].name = name; });
  return createGame({ rng });
}

let game = newGame();
/** The player's cards in each lot, once dealt. */
let hands = null;
let natural = null;
let selected = null;
let swapped = [];

const isArranging = () => game.phase === 'arrange';
const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const lotOf = (card) => LOTS.find((lot) => hands[lot].includes(card));

function swap(a, b) {
  const [from, to] = [lotOf(a), lotOf(b)];
  hands[from] = sortHand(hands[from].with(hands[from].indexOf(a), b));
  hands[to] = sortHand(hands[to].with(hands[to].indexOf(b), a));
  swapped = [a, b];
  selected = null;
}

function tap(card) {
  if (selected && lotOf(selected) !== lotOf(card)) swap(selected, card);
  else selected = selected === card ? null : card;
  render();
}

const buttons = Object.fromEntries(LOTS.map((lot) => [lot, Array.from({ length: LOT_SIZES[lot] }, (_, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('click', () => tap(hands[lot][index]));
  $(lot).append(button);
  return button;
})]));

/** Returns the lot in front of a weaker one, if any. */
const wrongLot = () => LOTS.slice(0, -1).find((lot, i) => compareHands(hands[lot], hands[LOTS[i + 1]]) > 0);

const changeText = (amount) => `(${amount < 0 ? '−' : '+'}${dollars(Math.abs(amount))})`;

function moneyText(seat) {
  const money = dollars(game.players[seat].money);
  return game.result ? `${money} ${changeText(game.result.payments[seat])}` : money;
}

function resultText() {
  const won = game.result.payments[HUMAN];
  if (won === 0) return 'You break even.';
  return `You ${won > 0 ? 'win' : 'lose'} ${dollars(Math.abs(won))}.`;
}

function statusText() {
  if (isArranging()) {
    if (natural) return `You have ${natural.type === 'dragon' ? 'a ' : ''}${natural.name}! Declare to beat every ordinary hand.`;
    const wrong = wrongLot();
    return `${wrong ? `Your ${wrong} hand beats your ${LOTS[LOTS.indexOf(wrong) + 1]} hand. ` : ''}Tap two cards to swap them.`;
  }
  if (!game.result) return 'Each hand you win earns $5 from a rival.';
  if (game.phase === 'deal') return resultText();
  return `${resultText()} ${gameOverText(SEATS.map(({ name }) => name), game.players.map(({ money }) => money))}`;
}

/** Says how the player did against a rival, whose natural takes the place of the count. */
function matchText(player, rival, lots) {
  if (rival.natural) return capitalize(rival.natural.name);
  if (!lots) return player.natural ? 'You win' : '';
  const [won, lost] = [1, -1].map((sign) => Object.values(lots).filter((difference) => Math.sign(difference) === sign).length);
  return `You ${won > lost ? 'win' : won < lost ? 'lose' : 'tie'} ${won}–${lost}`;
}

function renderRival({ id, name }, seat) {
  const [player, rival] = [game.players[HUMAN], game.players[seat]];
  const shown = Boolean(game.result);
  const lots = shown && !player.natural && !rival.natural ? compareLots(player.hands, rival.hands) : null;
  $(`${id}-name`).textContent = name;
  $(id).querySelector('.amount').textContent = moneyText(seat);
  $(id).querySelector('.match').textContent = matchText(player, rival, lots);
  $(id).querySelector('.hands').replaceChildren(...LOTS.map((lot) => {
    const fan = document.createElement('div');
    const cards = shown ? sortHand(rival.hands[lot]) : divide(rival.cards)[lot];
    const slots = Array.from({ length: LOT_SIZES[lot] }, (_, i) => cards[i]);
    fan.append(...slots.map((card) => makeCard(card, shown, `${name}'s card`)));
    fan.className = 'fan';
    fan.classList.toggle('beaten', lots?.[lot] > 0);
    fan.setAttribute('role', 'group');
    const outcome = lots ? `, ${lots[lot] > 0 ? 'you win' : lots[lot] < 0 ? 'you lose' : 'equal'}` : '';
    fan.setAttribute('aria-label', `${name}'s ${lot} hand${shown ? `: ${handName(cards)}${outcome}` : ''}`);
    return fan;
  }));
}

function renderPlayer() {
  const player = game.players[HUMAN];
  const wrong = isArranging() && wrongLot();
  $('player-label').textContent = `You: ${moneyText(HUMAN)}${player.natural ? ` · ${player.natural.name}` : ''}`;
  for (const lot of LOTS) {
    $(`${lot}-name`).textContent = `${capitalize(lot)}${hands ? `: ${handName(hands[lot])}` : ''}`;
    $(lot).parentElement.classList.toggle('wrong', lot === wrong);
    buttons[lot].forEach((button, index) => {
      const card = hands?.[lot][index];
      showCard(button, {
        card, label: `${capitalize(lot)} card ${index + 1}`, enabled: isArranging(), highlight: swapped.includes(card),
      });
      button.setAttribute('aria-pressed', Boolean(card) && card === selected);
    });
  }
}

function render() {
  RIVALS.forEach((rival, i) => renderRival(rival, i + 1));
  renderPlayer();
  $('status').textContent = statusText();
  $('playing').hidden = !isArranging();
  $('show').disabled = !(isArranging() && isInOrder(hands));
  $('declare').hidden = !natural;
  $('action').hidden = isArranging();
  $('action').textContent = game.phase === 'gameOver' ? 'New game' : game.result ? 'Next hand' : 'Deal';
}

/** Makes the player's choice for the hand, then the rivals', which shows every hand. */
function finish(choose) {
  choose();
  hands = Object.fromEntries(LOTS.map((lot) => [lot, sortHand(game.players[HUMAN].hands[lot])]));
  selected = null;
  swapped = [];
  RIVALS.forEach((_, i) => playHands(game, i + 1));
  render();
}

$('show').addEventListener('click', () => finish(() => setHands(game, HUMAN, hands)));
$('declare').addEventListener('click', () => finish(() => declare(game, HUMAN)));
$('action').addEventListener('click', () => {
  if (game.phase === 'gameOver') {
    game = newGame();
    hands = null;
    natural = null;
  } else {
    deal(game);
    const { cards } = game.players[HUMAN];
    hands = divide(sortHand(cards));
    natural = findNatural(cards);
  }
  render();
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
