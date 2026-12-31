import { RANKS, makeDeck, shuffle } from '../../deck.js';

const HAND_SIZE = 12;
const START_MONEY = 100;
export const CHIP = 5;
/** What each player adds to the side pot before a hand, in chips. */
const POT_CHIPS = 2;
/** Chips for an ordinary win, and for Tongit, a challenged Draw or a secret four. */
const WIN_CHIPS = 1;
const SPECIAL_CHIPS = 3;

const rankIndex = ([rank]) => RANKS.indexOf(rank);
export const cardValue = (card) => Math.min(rankIndex(card) + 1, 10);
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const without = (cards, removed) => cards.filter((card) => !removed.includes(card));

export const byRank = (a, b) => rankIndex(a) - rankIndex(b);
const isSet = (cards) => cards.length >= 3 && cards.every(([rank]) => rank === cards[0][0]);
const isRun = (cards) => cards.length >= 3 && cards.toSorted(byRank).every((card, i, sorted) =>
  card[1] === sorted[0][1] && rankIndex(card) === rankIndex(sorted[0]) + i);
export const isMeld = (cards) => isSet(cards) || isRun(cards);

/** Lists every meld that can be made from `cards`, including those that share cards. */
function allMelds(cards) {
  const sorted = cards.toSorted(byRank);
  const sets = [...Map.groupBy(cards, ([rank]) => rank).values()].filter(isSet)
    .flatMap((set) => (set.length === 3 ? [set] : [set, ...set.map((card) => without(set, [card]))]));
  const runs = [...Map.groupBy(sorted, ([, suit]) => suit).values()].flatMap((suited) =>
    suited.flatMap((_, start) => suited.slice(start + 2).map((_, i) => suited.slice(start, start + 3 + i)).filter(isRun)));
  return [...sets, ...runs];
}

/** Splits a hand into melds and `loose` cards, leaving the fewest `points`. */
export function arrange(cards) {
  const candidates = allMelds(cards);
  function search(open, points) {
    const best = { melds: [], points };
    open.forEach((meld, i) => {
      const compatible = open.slice(i + 1).filter((other) => !other.some((card) => meld.includes(card)));
      const rest = search(compatible, points - sum(meld.map(cardValue)));
      if (rest.points < best.points) Object.assign(best, { melds: [meld, ...rest.melds], points: rest.points });
    });
    return best;
  }
  const { melds, points } = search(candidates, sum(cards.map(cardValue)));
  return { melds, points, loose: without(cards, melds.flat()) };
}

const newPlayer = () => ({ money: START_MONEY, hand: [], melds: [], blocked: false });

/**
 * @typedef {{ player: number, type: string, [detail: string]: any }} Action
 * @typedef {{ type: string, winner: number | null, challenged: any, points: number[], payments: number[], pot: number }} Result
 */

/**
 * Phases: `deal` before each hand, `draw` and `play` for the two halves of a turn, `respond` while
 * a rival answers a call of Draw, and `gameOver` once a player has no money. The player whose
 * `turn` it is acts, and turns pass to the right, in order of index.
 *
 * A meld is `hidden` if it is a secret four, and `added` lists its cards from players other than its
 * owner. A `blocked` player cannot call Draw. The ends of `stock` and `discards` are their tops.
 */
export function createGame({ rng = Math.random } = {}) {
  const players = [newPlayer(), newPlayer(), newPlayer()];
  return {
    rng, phase: 'deal', hands: 0, dealer: Math.floor(rng() * players.length), turn: 0, stock: [], discards: [], players,
    pot: 0, lastWinner: /** @type {number | null} */ (null), caller: /** @type {number | null} */ (null), challengers: [],
    action: /** @type {Action | null} */ (null), result: /** @type {Result | null} */ (null),
  };
}

/** Whether leaving would lose progress. */
export const isActive = ({ hands, phase }) => hands > 0 && phase !== 'gameOver';

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

const isOpened = ({ melds }) => melds.length > 0;
const holds = ({ hand }, cards) => cards.every((card) => hand.includes(card));
/** Lists the players in turn order, starting `offset` places to the right of `player`. */
const seatsFrom = ({ players }, player, offset = 0) => players.map((_, i) => (player + offset + i) % players.length);

function record(game, type, details = {}) {
  game.action = { player: game.turn, type, ...details };
}

/** Fills the side pot and deals from the end of the deck, starting with the dealer. */
export function deal(game, deck = shuffle(makeDeck(), game.rng)) {
  assertLegal(game.phase === 'deal', 'deal');
  for (const player of game.players) {
    const share = Math.min(POT_CHIPS * CHIP, player.money);
    player.money -= share;
    game.pot += share;
    Object.assign(player, { hand: [], melds: [], blocked: false });
  }
  const { dealer } = game;
  for (let i = 0; i < HAND_SIZE; i++) {
    for (const seat of seatsFrom(game, dealer)) game.players[seat].hand.push(deck.pop());
  }
  game.players[dealer].hand.push(deck.pop());
  Object.assign(game, { phase: 'play', turn: dealer, stock: deck, discards: [], caller: null, challengers: [], action: null, result: null });
  game.hands++;
}

export function drawStock(game) {
  assertLegal(game.phase === 'draw', 'draw');
  const player = game.players[game.turn];
  player.hand.push(game.stock.pop());
  player.blocked = false;
  game.phase = 'play';
  record(game, 'draw');
}

/** Lists the groups of cards in hand that would make a meld with the top discard. */
export function takeOptions({ phase, discards, players, turn }) {
  if (phase !== 'draw' || discards.length === 0) return [];
  const top = discards.at(-1);
  return allMelds([...players[turn].hand, top]).filter((cards) => cards.includes(top)).map((cards) => without(cards, [top]));
}

function lay(player, cards, hidden) {
  player.hand = without(player.hand, cards);
  player.melds.push({ cards: isSet(cards) ? cards : cards.toSorted(byRank), hidden, added: [] });
}

/** Takes the top discard and exposes it in a meld with `cards` from the hand. */
export function takeDiscard(game, cards) {
  const player = game.players[game.turn];
  const card = game.discards.at(-1);
  assertLegal(game.phase === 'draw' && card && holds(player, cards) && isMeld([...cards, card]), 'take the discard');
  game.discards.pop();
  player.blocked = false;
  game.phase = 'play';
  lay(player, [...cards, card], false);
  record(game, 'take', { card });
  finishIfEmpty(game);
}

export const canMeld = ({ phase, players, turn }, cards) => phase === 'play' && holds(players[turn], cards) && isMeld(cards);

/** Exposes a meld from the hand, or lays it face down if it is a secret four. */
export function meld(game, cards) {
  assertLegal(canMeld(game, cards), 'meld');
  const hidden = isSet(cards) && cards.length === 4;
  lay(game.players[game.turn], cards, hidden);
  record(game, 'meld', { hidden });
  finishIfEmpty(game);
}

export const canLayOff = ({ phase, players, turn }, cards, target) =>
  phase === 'play' && cards.length > 0 && holds(players[turn], cards) && isMeld([...target.cards, ...cards]);

/** Adds cards from the hand to any meld on the table. */
export function layOff(game, cards, target) {
  assertLegal(canLayOff(game, cards, target), 'lay off');
  const player = game.players[game.turn];
  const owner = game.players.findIndex(({ melds }) => melds.includes(target));
  player.hand = without(player.hand, cards);
  target.cards.push(...cards);
  if (!isSet(target.cards)) target.cards.sort(byRank);
  if (owner !== game.turn) target.added.push(...cards);
  game.players[owner].blocked = true;
  record(game, 'layOff', { cards, owner });
  finishIfEmpty(game);
}

export const canTongit = ({ phase, players, turn }) => phase === 'play' && arrange(players[turn].hand).points === 0;

export function tongit(game) {
  assertLegal(canTongit(game), 'call Tongit');
  finishHand(game, 'tongit', game.turn);
}

function finishIfEmpty(game) {
  if (game.players[game.turn].hand.length === 0) tongit(game);
}

/** Ends the turn, and the hand if no loose cards are left or the stock is empty. */
export function discard(game, card) {
  const player = game.players[game.turn];
  assertLegal(game.phase === 'play' && holds(player, [card]), `discard ${card}`);
  player.hand = without(player.hand, [card]);
  game.discards.push(card);
  record(game, 'discard', { card });
  if (canTongit(game)) return tongit(game);
  if (game.stock.length === 0) {
    const opened = seatsFrom(game, game.turn).filter((seat) => isOpened(game.players[seat]));
    return finishHand(game, 'count', lowest(game, opened));
  }
  game.phase = 'draw';
  [game.turn] = seatsFrom(game, game.turn, 1);
}

export const canCallDraw = ({ phase, players, turn }) => phase === 'draw' && isOpened(players[turn]) && !players[turn].blocked;

export function callDraw(game) {
  assertLegal(canCallDraw(game), 'call Draw');
  record(game, 'callDraw');
  game.caller = game.turn;
  game.phase = 'respond';
  nextResponse(game);
}

/** Passes to the next opened rival of the caller, or ends the hand after the last. */
function nextResponse(game) {
  const { caller, challengers, players, turn } = game;
  const waiting = seatsFrom(game, turn, 1);
  const next = waiting.slice(0, waiting.indexOf(caller)).find((seat) => isOpened(players[seat]));
  if (next !== undefined) game.turn = next;
  else finishHand(game, 'draw', lowest(game, [...challengers, caller]));
}

export function fold(game) {
  assertLegal(game.phase === 'respond', 'fold');
  record(game, 'fold');
  nextResponse(game);
}

export function challenge(game) {
  assertLegal(game.phase === 'respond', 'challenge');
  record(game, 'challenge');
  game.challengers.push(game.turn);
  nextResponse(game);
}

const handPoints = ({ hand }) => arrange(hand).points;

/** Returns the player with the fewest points, the first of them if there is a tie, or null if there are none. */
function lowest({ players }, seats) {
  const points = seats.map((seat) => handPoints(players[seat]));
  return seats[points.indexOf(Math.min(...points))] ?? null;
}

/** Chips the winner collects from each loser, before any penalty. */
function winnings({ hand, melds }, isSpecial) {
  const owned = [...hand, ...melds.flatMap(({ cards, added }) => without(cards, added))];
  const aces = owned.filter(([rank]) => rank === 'A').length;
  const heldFours = RANKS.filter((rank) => hand.filter((card) => card[0] === rank).length === 4).length;
  const secrets = heldFours + melds.filter(({ hidden }) => hidden).length;
  return (isSpecial ? SPECIAL_CHIPS : WIN_CHIPS) + aces + SPECIAL_CHIPS * secrets;
}

/** Settles the hand. `winner` is null if nobody opened. */
function finishHand(game, type, winner) {
  const { players } = game;
  const challenged = game.challengers.length > 0;
  const payments = players.map(() => 0);
  const points = players.map(handPoints);
  if (winner !== null) {
    const chips = winnings(players[winner], type === 'tongit' || challenged);
    players.forEach((player, seat) => {
      if (seat === winner) return;
      const amount = Math.min((chips + Number(!isOpened(player))) * CHIP, player.money);
      payments[seat] = -amount;
      payments[winner] += amount;
    });
    game.dealer = winner;
  }
  players.forEach((player, seat) => { player.money += payments[seat]; });
  const isLastHand = players.some(({ money }) => money === 0);
  const pot = winner !== null && (isLastHand || winner === game.lastWinner) ? game.pot : 0;
  if (pot > 0) players[winner].money += pot;
  game.pot -= pot;
  game.lastWinner = winner;
  game.result = { type, winner, challenged, points, payments, pot };
  game.phase = isLastHand ? 'gameOver' : 'deal';
}
