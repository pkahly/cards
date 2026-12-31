import { playTurn } from './ai.js';
import { call, canFold, canRaise, createGame, deal, drawCards, fold, isActive, pot, raise, raiseAmount, toCall } from './game.js';
import { HAND_SIZE, handName } from '../../hands.js';
import { $, dollars, pause, preloadCards, rng, showCard, warnBeforeLeaving } from '../../page.js';

const HUMAN = 0;
const COMPUTER = 1;
const PAUSE_MS = 900;

let game = createGame({ rng });
/** Positions of the player's cards to replace. */
const chosen = new Set();

const isOver = () => game.phase === 'deal' || game.phase === 'gameOver';
const isComputerTurn = () => !isOver() && game.turn === COMPUTER;

function makeCards(id, tag) {
  const cards = Array.from({ length: HAND_SIZE }, () => document.createElement(tag));
  $(id).append(...cards);
  return cards;
}
const computerCards = makeCards('computer', 'div');
for (const card of computerCards) card.setAttribute('role', 'img');
const playerCards = makeCards('player', 'button');
playerCards.forEach((card, index) => {
  card.type = 'button';
  card.addEventListener('click', () => {
    if (!chosen.delete(index)) chosen.add(index);
    render();
  });
});

function actionText({ player, type, amount }) {
  const verb = player === HUMAN ? `You ${type}` : `Computer ${type}s`;
  if (type === 'draw') return `${verb} ${amount === 0 ? 'no' : amount} ${amount === 1 ? 'card' : 'cards'}.`;
  return `${verb}${amount > 0 ? ` ${dollars(amount)}` : ''}.`;
}

function resultText({ winner, pot: amount }) {
  if (winner === null) return `You split the ${dollars(amount)} pot.`;
  return `${winner === HUMAN ? 'You win' : 'Computer wins'} the ${dollars(amount)} pot.`;
}

function promptText() {
  if (game.phase === 'draw') return 'Tap the cards to replace.';
  if (game.phase === 'bet') return 'Your turn.';
  if (!game.result) return 'You and the computer each put $5 in the pot.';
  const broke = game.phase !== 'gameOver' ? '' : game.result.winner === HUMAN ? ' Computer is out of money!' : " You're out of money!";
  return resultText(game.result) + broke;
}

function statusText() {
  if (isComputerTurn()) return 'Computer is thinking…';
  const { action } = game;
  const showAction = action && (action.player === COMPUTER || action.type === 'fold');
  return `${showAction ? actionText(action) : ''} ${promptText()}`.trim();
}

function render() {
  const { phase, players, result } = game;
  const [you, computer] = players;
  const myTurn = !isOver() && !isComputerTurn();
  const drawing = myTurn && phase === 'draw';
  const betting = myTurn && phase === 'bet';
  const shown = result !== null && !result.folded;

  const label = (name, { money }, note) => [`${name}: ${dollars(money)}`, note].filter(Boolean).join(' · ');
  const drew = computer.drew === null ? '' : `drew ${computer.drew}`;
  $('computer-label').textContent = label('Computer', computer, shown ? handName(computer.cards) : drew);
  $('player-label').textContent = label('You', you, you.cards.length > 0 && handName(you.cards));
  $('pot').textContent = `Pot ${dollars(pot(game))}`;
  $('status').textContent = statusText();

  computerCards.forEach((element, index) => {
    showCard(element, { card: computer.cards[index], up: shown, label: `Computer's card ${index + 1}` });
  });
  playerCards.forEach((element, index) => {
    showCard(element, { card: you.cards[index], label: `Your card ${index + 1}`, enabled: drawing });
    if (drawing) element.setAttribute('aria-pressed', chosen.has(index));
    else element.removeAttribute('aria-pressed');
  });

  $('playing').hidden = !betting;
  $('fold').hidden = !canFold(game);
  $('call').textContent = canFold(game) ? `Call ${dollars(toCall(game))}` : 'Check';
  $('raise').hidden = !canRaise(game);
  $('raise').textContent = `${canFold(game) ? 'Raise' : 'Bet'} ${dollars(raiseAmount(game))}`;
  $('action').hidden = !isOver() && !drawing;
  $('action').textContent = drawing ? (chosen.size > 0 ? `Draw ${chosen.size}` : 'Keep all')
    : phase === 'gameOver' ? 'New game' : result ? 'Next hand' : 'Deal';
}

/** Renders, then plays for the computer while it is next. */
async function advance() {
  render();
  while (isComputerTurn()) {
    await pause(PAUSE_MS);
    playTurn(game);
    render();
  }
}

const onClick = (id, action) => $(id).addEventListener('click', () => {
  action(game);
  advance();
});

onClick('fold', fold);
onClick('call', call);
onClick('raise', raise);
onClick('action', () => {
  if (game.phase === 'gameOver') {
    game = createGame({ rng });
  } else if (game.phase === 'draw') {
    drawCards(game, [...chosen].sort());
    chosen.clear();
  } else {
    deal(game);
  }
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
