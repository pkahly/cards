import { makeDeck, shuffle } from '../../deck.js';

export const BET_STEP = 5;
const START_MONEY = 100;
const DECKS = 6;
const DEALER_STANDS = 17;

/** What each result returns, as a multiple of the bet already taken. */
const RETURNS = { blackjack: 2.5, win: 2, push: 1, lose: 0, bust: 0 };

const cardValue = ([rank]) => (rank === 'A' ? 1 : Number(rank) || 10);

export function handValue(cards) {
  const low = cards.reduce((sum, card) => sum + cardValue(card), 0);
  return low <= 11 && cards.some(([rank]) => rank === 'A') ? low + 10 : low;
}

const isTwoCard21 = (cards) => cards.length === 2 && handValue(cards) === 21;

/**
 * Phases: `bet` before each hand, `play` while the player acts, `dealer` while the dealer
 * does, and `gameOver` once the player cannot afford a bet. `money` excludes the bets on the table.
 */
export const createGame = ({ rng = Math.random } = {}) => ({
  rng, phase: 'bet', money: START_MONEY, bet: BET_STEP, rounds: 0, net: 0, shoe: [], dealer: [], holeUp: false, hands: [], active: 0,
});

/** Whether leaving would lose progress. */
export const isActive = ({ rounds, phase }) => rounds > 0 && phase !== 'gameOver';

function assertLegal(legal, action) {
  if (!legal) throw new Error(`Cannot ${action} now`);
}

export const maxBet = ({ money }) => Math.floor(money / BET_STEP) * BET_STEP;

export function canChangeBet(game, change) {
  const bet = game.bet + change;
  return game.phase === 'bet' && bet % BET_STEP === 0 && bet >= BET_STEP && bet <= maxBet(game);
}

export function changeBet(game, change) {
  assertLegal(canChangeBet(game, change), `change the bet by ${change}`);
  game.bet += change;
}

const newHand = (cards, bet) => ({ cards, bet, done: false, result: null });
const newShoe = (rng) => shuffle(Array.from({ length: DECKS }, makeDeck).flat(), rng);

/** Takes the bet and deals from the end of the shoe. */
export function deal(game, shoe = newShoe(game.rng)) {
  assertLegal(game.phase === 'bet', 'deal');
  const [first, up, second, hole] = [shoe.pop(), shoe.pop(), shoe.pop(), shoe.pop()];
  Object.assign(game, {
    shoe, dealer: [up, hole], holeUp: false, hands: [newHand([first, second], game.bet)], active: 0, phase: 'play',
  });
  game.money -= game.bet;
  game.rounds++;
  if (isTwoCard21(game.dealer)) game.hands[0].done = true;
  passTurn(game);
}

/** Moves on from finished hands, then to the dealer. */
function passTurn(game) {
  for (const hand of game.hands) if (handValue(hand.cards) >= 21) hand.done = true;
  const next = game.hands.findIndex(({ done }) => !done);
  if (next === -1) game.phase = 'dealer';
  else game.active = next;
}

export function hit(game) {
  assertLegal(game.phase === 'play', 'hit');
  game.hands[game.active].cards.push(game.shoe.pop());
  passTurn(game);
}

export function stand(game) {
  assertLegal(game.phase === 'play', 'stand');
  game.hands[game.active].done = true;
  passTurn(game);
}

/** Whether the active hand has two cards and the player can match its bet. */
function canRaise({ phase, hands, active, money }) {
  return phase === 'play' && hands[active].cards.length === 2 && money >= hands[active].bet;
}

export const canDouble = canRaise;

export function double(game) {
  assertLegal(canDouble(game), 'double');
  const hand = game.hands[game.active];
  game.money -= hand.bet;
  hand.bet *= 2;
  hand.done = true;
  hit(game);
}

export function canSplit(game) {
  if (!canRaise(game) || game.hands.length > 1) return false;
  const [[first], [second]] = game.hands[0].cards;
  return first === second;
}

export function split(game) {
  assertLegal(canSplit(game), 'split');
  const [{ cards, bet }] = game.hands;
  game.money -= bet;
  game.hands = cards.map((card) => newHand([card, game.shoe.pop()], bet));
  if (cards[0][0] === 'A') for (const hand of game.hands) hand.done = true;
  passTurn(game);
}

const hasBlackjack = ({ hands }) => hands.length === 1 && isTwoCard21(hands[0].cards);

/** Turns over the hole card, draws one card or settles the bets. */
export function dealerStep(game) {
  assertLegal(game.phase === 'dealer', 'play for the dealer');
  const contested = !hasBlackjack(game) && game.hands.some(({ cards }) => handValue(cards) <= 21);
  if (!game.holeUp) game.holeUp = true;
  else if (contested && handValue(game.dealer) < DEALER_STANDS) game.dealer.push(game.shoe.pop());
  else settle(game);
}

function resultOf(game, cards) {
  const [player, dealer] = [handValue(cards), handValue(game.dealer)];
  if (player > 21) return 'bust';
  if (hasBlackjack(game) !== isTwoCard21(game.dealer)) {
    if (hasBlackjack(game)) return 'blackjack';
    return 'lose';
  }
  if (dealer > 21 || player > dealer) return 'win';
  return player === dealer ? 'push' : 'lose';
}

function settle(game) {
  game.net = 0;
  for (const hand of game.hands) {
    hand.result = resultOf(game, hand.cards);
    hand.net = hand.bet * (RETURNS[hand.result] - 1);
    game.net += hand.net;
    game.money += hand.bet + hand.net;
  }
  game.phase = maxBet(game) < BET_STEP ? 'gameOver' : 'bet';
  game.bet = Math.max(BET_STEP, Math.min(game.bet, maxBet(game)));
}
