import {
  BET_STEP, canChangeBet, canDouble, canSplit, changeBet, createGame, deal, dealerStep, double, handValue, hit, isActive, split, stand,
} from './game.js';
import { $, dollars, pause, preloadCards, rng, showCard, warnBeforeLeaving } from '../../page.js';

const PAUSE_MS = 700;
const RESULT_NAMES = { blackjack: 'Won', win: 'Won', push: 'Push', lose: 'Lost', bust: 'Lost' };

let game = createGame({ rng });

/**
 * Lays out cards in a row. `isUp` tells whether the card at an index is face up.
 * @param {string[]} cards
 * @param {string} label
 * @param {(index: number) => boolean} [isUp]
 */
function cardRow(cards, label, isUp = () => true) {
  return (cards.length ? cards : [undefined]).map((card, index) => {
    const slot = document.createElement('div');
    const element = document.createElement('div');
    element.setAttribute('role', 'img');
    showCard(element, { card, up: isUp(index), label: `${label} card ${index + 1}` });
    slot.append(element);
    return slot;
  });
}

function handSection(hand, index) {
  const single = game.hands.length <= 1;
  const active = game.phase === 'play' && index === game.active;
  const name = single ? 'You' : `Hand ${index + 1}`;
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  const cards = document.createElement('div');
  section.className = 'hand';
  section.setAttribute('aria-label', name);
  if (active && !single) section.setAttribute('aria-current', 'true');
  heading.textContent = hand ? `${single ? 'You: ' : ''}${handValue(hand.cards)} · ${stakeText(hand)}` : 'You';
  cards.className = 'cards';
  cards.append(...cardRow(hand?.cards ?? [], single ? 'Your' : name));
  section.append(heading, cards);
  return section;
}

function stakeText({ bet, result, net }) {
  if (!result) return dollars(bet);
  return net === 0 ? RESULT_NAMES[result] : `${RESULT_NAMES[result]} ${dollars(Math.abs(net))}`;
}

function resultText({ hands, net, phase }) {
  const result = hands.length === 1 ? hands[0].result : null;
  const prefix = { blackjack: 'Blackjack! ', bust: 'Bust! ' }[result] ?? '';
  const outcome = net > 0 ? `You win ${dollars(net)}.`
    : net < 0 ? `You lose ${dollars(-net)}.`
      : result === 'push' ? 'Push: you get your bet back.' : 'You break even.';
  return `${prefix}${outcome}${phase === 'gameOver' ? " You're out of money!" : ''}`;
}

function statusText() {
  switch (game.phase) {
    case 'play': return game.hands.length === 1 ? 'Your turn.' : `Your turn: hand ${game.active + 1} of ${game.hands.length}.`;
    case 'dealer': return "Dealer's turn…";
    default: return game.rounds === 0 ? 'Place your bet.' : resultText(game);
  }
}

function render() {
  const { phase, dealer, holeUp, hands } = game;
  const shown = holeUp ? dealer : dealer.slice(0, 1);
  $('dealer-label').textContent = dealer.length ? `Dealer: ${handValue(shown)}` : 'Dealer';
  $('dealer').replaceChildren(...cardRow(dealer, "Dealer's", (index) => holeUp || index === 0));
  $('hands').replaceChildren(...(hands.length ? hands : [undefined]).map(handSection));
  $('money').textContent = dollars(game.money);
  $('status').textContent = statusText();

  $('betting').hidden = phase !== 'bet';
  $('bet').textContent = `Bet ${dollars(game.bet)}`;
  $('less').disabled = !canChangeBet(game, -BET_STEP);
  $('more').disabled = !canChangeBet(game, BET_STEP);
  $('action').hidden = phase !== 'bet' && phase !== 'gameOver';
  $('action').textContent = phase === 'gameOver' ? 'New game' : 'Deal';

  $('playing').hidden = phase !== 'play';
  $('double').disabled = !canDouble(game);
  $('split').hidden = !canSplit(game);
}

/** Renders, then plays for the dealer if it is next. */
async function advance() {
  render();
  while (game.phase === 'dealer') {
    await pause(PAUSE_MS);
    dealerStep(game);
    render();
  }
}

const onClick = (id, action) => $(id).addEventListener('click', () => {
  action(game);
  advance();
});

onClick('less', () => changeBet(game, -BET_STEP));
onClick('more', () => changeBet(game, BET_STEP));
onClick('hit', hit);
onClick('stand', stand);
onClick('double', double);
onClick('split', split);
onClick('action', () => {
  if (game.phase === 'gameOver') game = createGame({ rng });
  else deal(game);
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
