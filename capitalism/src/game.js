import { makeDeck, rankName, shuffle } from '../../deck.js';

/** Titles from first to last place. */
export const TITLES = ['President', 'Vice President', 'Citizen 1', 'Citizen 2', 'Scum 1', 'Scum 2'];
const PLAYERS = TITLES.length;
const LAST = PLAYERS - 1;
/** How many cards the President and the Vice President exchange, with the Scum as far from the other end. */
const EXCHANGED = [2, 1];
/** Ranks from lowest to highest. */
const RANKS = '3456789TJQKA2';
const TRUMP = '2';

export const rankOf = ([rank]) => RANKS.indexOf(rank);
export const isTrump = ([rank]) => rank === TRUMP;
const without = (cards, removed) => cards.filter((card) => !removed.includes(card));

/** Sorts from low to high. */
export const sortHand = (cards) => cards.toSorted((a, b) => rankOf(a) - rankOf(b));

export function playName(cards) {
  const rank = rankName(cards[0][0]);
  return [rank, `pair of ${rank}s`, `three ${rank}s`, `four ${rank}s`][cards.length - 1];
}

/**
 * @typedef {{ hand: string[], rank: number | null, place: number | null, mark: string | null }} Player
 * @typedef {{ player: number, cards: string[] }} Trick
 * @typedef {{ player: number, place: number, stuck: boolean }} Finish
 * @typedef {Trick & { type: string, clears: boolean, skipped: number | null, finished: Finish[] }} Action
 * @typedef {{ from: number, to: number, cards: string[] }} Gift
 */

/**
 * Phases: `deal` before each round, `exchange` while the President and the Vice President return cards, and `play`.
 * Players are numbered for good, and `seats` lists them in turn order. A player's `rank` is their place in the last
 * finished round, `place` their place in this one, and `mark` whether their latest turn in this trick was a `pass`
 * or a `skip`. `trick` is the play to beat and its player, null when the next player leads. `gifts` lists the cards
 * exchanged, and `action` describes the latest turn.
 */
export const createGame = ({ rng = Math.random } = {}) => ({
  rng, phase: 'deal', rounds: 0,
  players: Array.from({ length: PLAYERS }, () => /** @type {Player} */ ({ hand: [], rank: null, place: null, mark: null })),
  seats: Array.from({ length: PLAYERS }, (_, player) => player), turn: 0,
  trick: /** @type {Trick | null} */ (null), gifts: /** @type {Gift[]} */ ([]), action: /** @type {Action | null} */ (null),
});

/** Whether leaving would lose progress. */
export const isActive = ({ rounds }) => rounds > 0;

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

const isOut = ({ players }, player) => players[player].place !== null;
const seatAfter = ({ seats }, player) => seats[(seats.indexOf(player) + 1) % PLAYERS];
const playerRanked = ({ players }, rank) => players.findIndex((player) => player.rank === rank);
const holds = ({ players, turn }, cards) => new Set(cards).size === cards.length
  && cards.every((card) => players[turn].hand.includes(card));

/** Deals every card, starting with the leader: a random player at first, then the President. */
export function deal(game) {
  assertLegal(game.phase === 'deal', 'deal');
  const { players, seats, rng } = game;
  const first = game.rounds === 0;
  if (!first) seats.sort((a, b) => players[a].rank - players[b].rank);
  const start = first ? Math.floor(rng() * PLAYERS) : 0;
  const deck = shuffle(makeDeck(), rng);
  seats.forEach((player, seat) => {
    const offset = (seat - start + PLAYERS) % PLAYERS;
    Object.assign(players[player], { hand: deck.filter((_, i) => i % PLAYERS === offset), place: null, mark: null });
  });
  Object.assign(game, { phase: first ? 'play' : 'exchange', turn: seats[start], trick: null, gifts: [], action: null });
  game.rounds++;
  if (!first) EXCHANGED.forEach((count, rank) => {
    const from = playerRanked(game, LAST - rank);
    move(game, from, playerRanked(game, rank), sortHand(players[from].hand).slice(-count));
  });
}

function move({ players, gifts }, from, to, cards) {
  players[from].hand = without(players[from].hand, cards);
  players[to].hand.push(...cards);
  gifts.push({ from, to, cards });
}

/** How many cards the player whose turn it is returns in the exchange. */
export const giveCount = ({ players, turn }) => EXCHANGED[players[turn].rank];

export const canGive = (game, cards) => game.phase === 'exchange' && cards.length === giveCount(game) && holds(game, cards);

/** Returns cards to the Scum who gave their best. The President leads once the Vice President has done so too. */
export function give(game, cards) {
  assertLegal(canGive(game, cards), `give ${cards.join(' ')}`);
  const { rank } = game.players[game.turn];
  move(game, game.turn, playerRanked(game, LAST - rank), cards);
  const isLast = rank === EXCHANGED.length - 1;
  game.turn = playerRanked(game, isLast ? 0 : rank + 1);
  if (isLast) game.phase = 'play';
}

/** Whether a set of one rank follows the play before it. A 2 beats anything, but only alone and never as a lead. */
function follows({ trick }, cards) {
  if (isTrump(cards[0])) return trick !== null && cards.length === 1;
  return !trick || (cards.length === trick.cards.length && rankOf(cards[0]) >= rankOf(trick.cards[0]));
}

export const canPlay = (game, cards) => game.phase === 'play' && cards.length > 0 && holds(game, cards)
  && cards.every(([rank]) => rank === cards[0][0]) && follows(game, cards);

export const canPass = ({ phase, trick }) => phase === 'play' && trick !== null;

/** Lists the plays that the player whose turn it is can make, one for each rank and size, from low to high. */
export const options = (game) => [...Map.groupBy(sortHand(game.players[game.turn].hand), ([rank]) => rank).values()]
  .flatMap((group) => group.map((_, i) => group.slice(0, i + 1))).filter((cards) => follows(game, cards));

/** Plays cards. A 2 clears the pile and its player leads. An equal rank skips the next player. */
export function play(game, cards) {
  assertLegal(canPlay(game, cards), `play ${cards.join(' ')}`);
  const { players, turn, trick } = game;
  const clears = isTrump(cards[0]);
  const skips = !clears && trick !== null && rankOf(cards[0]) === rankOf(trick.cards[0]);
  players[turn].hand = without(players[turn].hand, cards);
  players[turn].mark = null;
  game.action = { player: turn, type: 'play', cards, clears, skipped: null, finished: [] };
  if (players[turn].hand.length === 0) finish(game, turn);
  if (game.phase !== 'play') return;
  if (clears) lead(game, turn);
  else {
    game.trick = { player: turn, cards };
    advance(game, skips);
  }
}

export function pass(game) {
  assertLegal(canPass(game), 'pass');
  game.players[game.turn].mark = 'pass';
  game.action = { player: game.turn, type: 'pass', cards: [], clears: false, skipped: null, finished: [] };
  advance(game, false);
}

/** Gives the turn to the next player with cards, or the lead if it comes back to the last to play. */
function advance(game, skips) {
  const { players, trick, action } = game;
  let next = seatAfter(game, game.turn);
  while (next !== trick.player && (isOut(game, next) || skips)) {
    if (!isOut(game, next)) {
      skips = false;
      players[next].mark = 'skip';
      action.skipped = next;
    }
    next = seatAfter(game, next);
  }
  if (next === trick.player) lead(game, next);
  else game.turn = next;
}

/** Clears the pile. The first player from `player` on who has more than twos leads, and those with only twos are out. */
function lead(game, player) {
  const { players } = game;
  game.trick = null;
  for (const each of players) each.mark = null;
  while (game.phase === 'play' && (isOut(game, player) || players[player].hand.every(isTrump))) {
    if (!isOut(game, player)) finish(game, player, true);
    player = seatAfter(game, player);
  }
  if (game.phase === 'play') game.turn = player;
}

/** Gives a player the best free title, or the worst if they are stuck with twos. The round ends with one player left. */
function finish(game, player, stuck = false) {
  const { players, action } = game;
  const free = TITLES.map((_, place) => place).filter((place) => players.every((each) => each.place !== place));
  const place = stuck ? free.at(-1) : free[0];
  players[player].place = place;
  if (stuck) players[player].hand = [];
  action.finished.push({ player, place, stuck });
  if (free.length > 2) return;
  players.find((each) => each.place === null).place = free.find((other) => other !== place);
  for (const each of players) each.rank = each.place;
  Object.assign(game, { phase: 'deal', trick: null });
}
