import { makeDeck, RANKS, shuffle } from '../../deck.js';

/** The cards a player needs for a war: one face down and one face up. */
const WAR_CARDS = 2;

const strength = ([rank]) => (rank === 'A' ? RANKS.length : RANKS.indexOf(rank));

/**
 * Phases: `battle` before each battle, `war` after a tie, and `gameOver`. `winner` is the player who
 * won the last battle, or the finished game, and null after a tie. `won` counts the cards they took.
 * Decks end with their top card. `table` shows the last battle until the next one starts.
 */
export function createGame({ rng = Math.random } = {}) {
  const cards = shuffle(makeDeck(), rng);
  const half = cards.length / 2;
  const players = [cards.slice(0, half), cards.slice(half)].map((deck) => ({ deck, table: [] }));
  return { rng, phase: 'battle', players, winner: null, won: 0, shortOfCards: false };
}

/** Whether leaving would lose progress. */
export const isActive = ({ players, phase }) => players[0].table.length > 0 && phase !== 'gameOver';

/** Plays each player's next card, or in a war their next two. */
export function play(game) {
  const { phase, players } = game;
  if (phase === 'gameOver') throw new Error('Cannot play now');
  for (const player of players) {
    if (phase === 'war') player.table.push({ card: player.deck.pop(), up: false });
    else player.table = [];
    player.table.push({ card: player.deck.pop(), up: true });
  }
  const [yours, theirs] = players.map(({ table }) => strength(table.at(-1).card));
  if (yours === theirs) startWar(game);
  else collect(game, yours > theirs ? 0 : 1);
}

function startWar(game) {
  const [yours, theirs] = game.players.map(({ deck }) => deck.length);
  game.winner = null;
  game.shortOfCards = Math.min(yours, theirs) < WAR_CARDS;
  game.phase = game.shortOfCards ? 'gameOver' : 'war';
  if (game.shortOfCards && yours !== theirs) game.winner = yours > theirs ? 0 : 1;
}

/** Puts the cards on the table under the winner's deck, shuffled because a fixed order can repeat forever. */
function collect(game, winner) {
  const cards = game.players.flatMap(({ table }) => table.map(({ card }) => card));
  game.winner = winner;
  game.won = cards.length;
  game.players[winner].deck.unshift(...shuffle(cards, game.rng));
  game.phase = game.players[1 - winner].deck.length === 0 ? 'gameOver' : 'battle';
}
