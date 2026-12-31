/** The page of a game of swapping cards in a grid against the computer. */
import { drawStock, flipCard, isActive, nextRound, releaseDrawn, swapDrawn, takeDiscard } from './grid.js';
import { loadHistory, recordGame } from './history.js';
import { $, pause, rng, showCard, STANDARD_CARDS, warnBeforeLeaving } from './page.js';

const HUMAN = 0;
const COMPUTER = 1;
const PILE_NAMES = { stock: 'draw pile', discard: 'discard pile' };
const PAUSE_MS = 900;

/** The options from `startDuel`. */
let name;
let rules;
let ai;
let cards;
let roundLabel;
let roundNote;

let game;
let slots;
/** @type {number | null} */
let changed = null;
let computerMove = '';

const makeSlots = (id, onClick) => Array.from({ length: game.rules.size }, (_, index) => {
  const slot = document.createElement('button');
  slot.type = 'button';
  slot.addEventListener('click', () => onClick?.(index));
  $(id).append(slot);
  return slot;
});

function statusText() {
  const last = game.history.at(-1);
  switch (game.phase) {
    case 'reveal':
      return game.grids[HUMAN].some(({ up }) => up) ? 'Tap one more card to turn over.' : 'Tap two cards to turn over.';
    case 'draw': {
      if (game.turn === COMPUTER) return 'Computer is thinking…';
      const prompt = game.closer === null ? 'Your turn:' : 'Last turn:';
      return `${computerMove} ${prompt} take from the draw or discard pile.`.trim();
    }
    case 'place':
      if (game.turn === COMPUTER) return `Computer took a card from the ${PILE_NAMES[game.drawn.from]}.`;
      return game.drawn.from === 'stock'
        ? 'Tap a card to replace, or tap the trash to discard.'
        : 'Tap a card to replace, or tap the trash to put it back.';
    case 'flip':
      return 'Tap a face-down card to turn over.';
    case 'roundOver':
      return `Round ${game.round}: you ${last[HUMAN]}, computer ${last[COMPUTER]}. ${roundNote(game)}`.trim();
    case 'gameOver': {
      const [you, computer] = game.totals;
      const result = you === computer ? "It's a tie" : you < computer ? 'You win' : 'Computer wins';
      return `${result}! Final score: you ${you}, computer ${computer}. ${roundNote(game)}`.trim();
    }
  }
}

function render() {
  const { phase, grids, totals, drawn } = game;
  const myTurn = game.turn === HUMAN;
  const drawing = myTurn && phase === 'draw';
  const placing = myTurn && phase === 'place';
  const flipping = myTurn && (phase === 'flip' || phase === 'reveal');
  const show = (element, options) => showCard(element, { ...options, cards });

  grids.forEach((grid, player) => grid.forEach(({ card, up, cleared }, index) => show(slots[player][index], {
    card,
    up,
    cleared,
    label: `${player === HUMAN ? 'Your' : "Computer's"} card ${index + 1}`,
    enabled: player === HUMAN && ((placing && !cleared) || (flipping && !up)),
    highlight: player === COMPUTER && index === changed,
  })));
  show($('stock'), { card: 'back', up: false, label: 'Draw pile', enabled: drawing });
  show($('discard'), { card: game.discard.at(-1), label: 'Discard pile', enabled: drawing });
  show($('drawn'), { card: drawn?.card, label: 'Drawn card' });
  $('held').hidden = !drawn;
  $('trash').hidden = !placing;
  $('trash').setAttribute('aria-label', drawn?.from === 'discard' ? 'Put back on the discard pile' : 'Discard');

  ['player', 'opponent'].forEach((name, player) => {
    $(`${name}-total`).textContent = totals[player];
    $(`${name}-live`).textContent = rules.scoreGrid(grids[player]);
  });
  $('round').textContent = roundLabel(game);
  $('status').textContent = statusText();
  $('action').hidden = phase !== 'roundOver' && phase !== 'gameOver';
  $('action').textContent = phase === 'gameOver' ? 'New game' : 'Next round';
}

async function computerTurn() {
  await pause(PAUSE_MS);
  ai.draw(game);
  const { card, from } = game.drawn;
  render();
  await pause(PAUSE_MS);
  const before = [...game.grids[COMPUTER]];
  const index = ai.place(game);
  changed = index;
  const slot = game.grids[COMPUTER][index];
  computerMove = slot === before[index]
    ? `Computer discarded and turned over the ${cards.cardName(slot.card)}.`
    : slot.cleared
      ? `Computer cleared a column with the ${cards.cardName(card)}.`
      : `Computer kept the ${cards.cardName(card)} from the ${PILE_NAMES[from]}.`;
  advance();
  if (game.phase === 'draw' && game.closer === COMPUTER) $('last-turn').showModal();
}

/** Renders, then records a finished game or plays for the computer if it is next. */
function advance() {
  render();
  if (game.phase === 'gameOver') recordGame(name, game.totals);
  if (game.phase === 'draw' && game.turn === COMPUTER) computerTurn();
}

function startRound() {
  changed = null;
  computerMove = '';
  advance();
}

function newGame() {
  game = rules.createGame({ rng });
  startRound();
}

function clickCard(index) {
  if (game.phase === 'reveal') {
    rules.revealCard(game, index);
    if (game.phase === 'reveal' && game.turn === COMPUTER) ai.reveal(game);
  } else if (game.phase === 'flip') {
    flipCard(game, index);
  } else {
    swapDrawn(game, index);
  }
  advance();
}

function row(...cells) {
  const tr = document.createElement('tr');
  tr.append(...cells.map((text) => {
    const td = document.createElement('td');
    td.textContent = text;
    return td;
  }));
  return tr;
}

function showScores() {
  $('scores').querySelector('tbody').replaceChildren(...game.history.map((s, i) => row(i + 1, ...s)));
  $('scores').querySelector('tfoot').replaceChildren(row('Total', ...game.totals));
  $('scores').showModal();
}

function showHistory() {
  const counts = { Won: 0, Lost: 0, Tied: 0 };
  const rows = loadHistory(name).map(({ date, scores: [you, computer] }) => {
    const result = you === computer ? 'Tied' : you < computer ? 'Won' : 'Lost';
    counts[result]++;
    return row(new Date(date).toLocaleDateString(undefined, { dateStyle: 'short' }), you, computer, result);
  });
  $('history-summary').textContent = rows.length === 0
    ? 'No finished games yet.'
    : `${rows.length} ${rows.length === 1 ? 'game' : 'games'}: ${counts.Won} won, ${counts.Lost} lost, ${counts.Tied} tied`;
  $('history').querySelector('.scroll').hidden = rows.length === 0;
  $('history').querySelector('tbody').replaceChildren(...rows.reverse());
  $('history').showModal();
}

$('stock').addEventListener('click', () => {
  drawStock(game);
  advance();
});
$('discard').addEventListener('click', () => {
  takeDiscard(game);
  advance();
});
$('trash').addEventListener('click', () => {
  releaseDrawn(game);
  advance();
});
$('action').addEventListener('click', () => {
  if (game.phase === 'gameOver') {
    newGame();
  } else {
    nextRound(game);
    startRound();
  }
});
$('scores-button').addEventListener('click', showScores);
$('history-button').addEventListener('click', showHistory);
$('rules-button').addEventListener('click', () => $('rules').showModal());

/**
 * Starts playing the game called `name` with its `rules` and `ai` modules.
 * `cards` names and paints its cards, as `STANDARD_CARDS` does.
 * `roundLabel` describes the current round, and `roundNote` adds to a finished round's result.
 */
export function startDuel({ cards: look = STANDARD_CARDS, ...options }) {
  cards = look;
  ({ name, rules, ai, roundLabel, roundNote = () => '' } = options);
  game = rules.createGame({ rng });
  slots = [makeSlots('player', clickCard), makeSlots('opponent')];
  warnBeforeLeaving(() => isActive(game));
  startRound();
}
