import { createGame, isActive, play } from './game.js';
import { $, makeCard, pause, plural, preloadCards, rng, warnBeforeLeaving } from '../../page.js';

const PAUSE_MS = 700;
const PLAYERS = [
  { id: 'player', name: 'You', possessive: 'Your' },
  { id: 'computer', name: 'Computer', possessive: "Computer's" },
];

let game = createGame({ rng });
/**
 * Identifies the current run of auto-play, or null.
 * @type {object | null}
 */
let autoRun = null;

function gameOverText({ winner, shortOfCards }) {
  if (winner === null) return "Both are short of cards for a war. It's a draw!";
  const result = winner === 0 ? 'You win!' : 'Computer wins!';
  if (shortOfCards) return `${winner === 0 ? 'Computer is' : 'You are'} short of cards for a war. ${result}`;
  return `${winner === 0 ? 'You have' : 'Computer has'} all the cards. ${result}`;
}

function statusText() {
  if (game.phase === 'gameOver') return gameOverText(game);
  if (game.phase === 'war') return "It's a tie: war!";
  if (game.winner === null) return 'The higher card wins both.';
  return `${game.winner === 0 ? 'You win' : 'Computer wins'} ${plural(game.won, 'card')}.`;
}

function render() {
  game.players.forEach(({ deck, table }, index) => {
    const { id, name, possessive } = PLAYERS[index];
    const cards = table.length ? table : [{}];
    $(id).classList.toggle('winner', index === game.winner);
    $(`${id}-label`).textContent = `${name}: ${plural(deck.length, 'card')}`;
    $(id).querySelector('.deck').replaceChildren(makeCard(deck.at(-1), false, `${possessive} deck`));
    $(id).querySelector('.fan').replaceChildren(
      ...cards.map(({ card, up }, i) => makeCard(card, up, `${possessive} card ${i + 1}`)),
    );
  });
  const over = game.phase === 'gameOver';
  $('status').textContent = statusText();
  $('action').textContent = over ? 'New game' : game.phase === 'war' ? 'War!' : 'Play';
  $('action').disabled = Boolean(autoRun);
  $('auto').hidden = over;
  $('auto').setAttribute('aria-pressed', Boolean(autoRun));
}

function playTurn() {
  play(game);
  if (game.phase === 'gameOver') autoRun = null;
  render();
}

async function startAuto() {
  const run = {};
  autoRun = run;
  while (autoRun === run) {
    playTurn();
    await pause(PAUSE_MS);
  }
}

$('action').addEventListener('click', () => {
  if (game.phase !== 'gameOver') return playTurn();
  game = createGame({ rng });
  render();
});
$('auto').addEventListener('click', () => {
  if (!autoRun) return startAuto();
  autoRun = null;
  render();
});
$('rules-button').addEventListener('click', () => $('rules').showModal());

preloadCards();
warnBeforeLeaving(() => isActive(game));
render();
