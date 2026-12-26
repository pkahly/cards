import test from 'node:test';
import assert from 'node:assert/strict';
import {
  call, canFold, canRaise, compareHands, createGame, deal, drawCards, fold, handName, isActive, pot, raise, raiseAmount, toCall,
} from '../../poker/src/game.js';
import { seededRng } from '../../deck.js';

const [YOU, COMPUTER] = [0, 1];
const PAIR = '7S 7H 2D 9C KS';
const HIGH = 'QS JH 3D 8C 5S';

/** Deals known hands, then `next` cards in drawing order. You act first unless `dealer` is you. */
function dealt({ you = PAIR, computer = HIGH, next = '', money = [100, 100], dealer = COMPUTER } = {}) {
  const game = createGame();
  game.dealer = dealer;
  game.players.forEach((player, i) => { player.money = money[i]; });
  const hands = [you.split(' '), computer.split(' ')];
  const order = [hands[1 - dealer], hands[dealer]];
  deal(game, [...order[0].flatMap((card, i) => [card, order[1][i]]), ...next.split(' ')].reverse());
  return game;
}

const checkRound = (game) => { call(game); call(game); };
const keepAll = (game) => { drawCards(game, []); drawCards(game, []); };
const money = (game) => game.players.map((player) => player.money);

test('hands rank from high card to straight flush, with kickers deciding ties', () => {
  const ascending = [
    '2S 3H 4D 5C 7S', 'QS JH 3D 8C 5S', 'AS JH 3D 8C 5S', '2S 2H 3D 4C 5S', '7S 7H 2D 9C QS', '7D 7C 2S 9H KS', 'AS AH 2D 3C 4S',
    '3S 3H 2D 2C 4S', 'KS KH 2D 2C 4S', 'KS KH 3D 3C 2S', 'KS KH 3D 3C 4S', '2S 2H 2D 3C 4S', 'AS 2H 3D 4C 5S', '2S 3H 4D 5C 6S',
    'TS JH QD KC AS', '2S 3S 4S 5S 7S', 'AS 3S 4S 5S 7S', '2S 2H 2D AC AS', '3S 3H 3D 2C 2S', '2S 2H 2D 2C AS', '3S 3H 3D 3C 2S',
    'AS 2S 3S 4S 5S', '9H TH JH QH KH', 'TH JH QH KH AH',
  ].map((hand) => hand.split(' '));
  for (const [i, low] of ascending.entries()) for (const high of ascending.slice(i + 1)) {
    assert.ok(compareHands(low, high) < 0, `${low} below ${high}`);
    assert.ok(compareHands(high, low) > 0, `${high} above ${low}`);
  }
  assert.equal(compareHands('KS KH 3D 3C 4S'.split(' '), '3S 4H KD 3H KC'.split(' ')), 0);
});

test('hands do not wrap around the ace into a straight', () => {
  assert.equal(handName('QS KH AD 2C 3S'.split(' ')), 'ace high');
});

test('hands have names', () => {
  const names = {
    'QS JH 3D 8C 5S': 'queen high',
    '6S 6H 2D 9C KS': 'pair of 6s',
    'KS KH TD TC 4S': 'two pair, kings and 10s',
    '7S 7H 7D 9C KS': 'three 7s',
    'AS 2H 3D 4C 5S': 'straight to the 5',
    'TS JH QD KC AS': 'straight to the ace',
    '2S 3S 4S 5S 7S': 'flush, 7 high',
    '2S 2H 2D AC AS': 'full house, 2s over aces',
    '3S 3H 3D 3C 2S': 'four 3s',
    '9H TH JH QH KH': 'straight flush to the king',
    'TH JH QH KH AH': 'royal flush',
  };
  for (const [hand, name] of Object.entries(names)) assert.equal(handName(hand.split(' ')), name);
});

test('each player antes $5 of $100 and gets five different cards', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.equal(game.phase, 'deal');
  assert.deepEqual(money(game), [100, 100]);
  deal(game);
  assert.deepEqual(money(game), [95, 95]);
  assert.equal(pot(game), 10);
  assert.equal(game.phase, 'bet');
  assert.equal(new Set([...game.players.flatMap(({ cards }) => cards), ...game.deck]).size, 52);
  assert.deepEqual(game.players.map(({ cards }) => cards.length), [5, 5]);
  assert.throws(() => deal(game));
});

test('the deal alternates, and the other player acts first', () => {
  const game = createGame({ rng: seededRng(1) });
  for (const first of [YOU, COMPUTER, YOU]) {
    deal(game);
    assert.equal(game.turn, first);
    raise(game);
    fold(game);
  }
});

test('two checks end a betting round without adding to the pot', () => {
  const game = dealt();
  assert.equal(canFold(game), false);
  assert.throws(() => fold(game), 'nothing to fold to');
  checkRound(game);
  assert.equal(game.phase, 'draw');
  assert.equal(game.turn, YOU);
  assert.equal(pot(game), 10);
  assert.throws(() => call(game));
  assert.throws(() => raise(game));
});

test('a bet must be called, raised or folded to', () => {
  const game = dealt();
  call(game);
  raise(game);
  assert.equal(game.turn, YOU);
  assert.equal(toCall(game), 5);
  raise(game);
  assert.equal(toCall(game), 5);
  assert.deepEqual(money(game), [85, 90]);
  call(game);
  assert.equal(game.phase, 'draw');
  assert.deepEqual(money(game), [85, 85]);
  assert.equal(pot(game), 30);
});

test('bets double after the draw', () => {
  const game = dealt();
  assert.equal(raiseAmount(game), 5);
  checkRound(game);
  keepAll(game);
  assert.equal(game.phase, 'bet');
  assert.equal(game.turn, YOU);
  assert.equal(raiseAmount(game), 10);
});

test('a betting round allows one bet and three raises', () => {
  const game = dealt();
  for (let i = 0; i < 4; i++) raise(game);
  assert.equal(canRaise(game), false);
  assert.throws(() => raise(game));
  call(game);
  keepAll(game);
  assert.equal(canRaise(game), true, 'the next round starts again');
});

test('nobody can bet more than the other player can call', () => {
  const game = dealt({ money: [185, 15] });
  checkRound(game);
  keepAll(game);
  assert.equal(raiseAmount(game), 10);
  raise(game);
  assert.equal(canRaise(game), false, 'the computer can only call');
  call(game);
  assert.deepEqual(money(game), [200, 0]);
  assert.equal(game.phase, 'gameOver');
});

test('a raise can be smaller than usual when little money is left', () => {
  const game = dealt({ money: [190, 10] });
  checkRound(game);
  keepAll(game);
  assert.equal(raiseAmount(game), 5);
});

test('betting is skipped once a player has no money left', () => {
  const game = dealt({ money: [195, 5] });
  assert.equal(game.phase, 'draw');
  keepAll(game);
  assert.equal(game.phase, 'gameOver');
  assert.deepEqual(money(game), [200, 0]);
});

test('drawing replaces the chosen cards where they were', () => {
  const game = dealt({ next: '7D 3C 4H AC' });
  checkRound(game);
  drawCards(game, [2, 3, 4]);
  assert.deepEqual(game.players[YOU].cards, ['7S', '7H', '7D', '3C', '4H']);
  assert.equal(game.players[YOU].drew, 3);
  assert.equal(game.turn, COMPUTER);
  drawCards(game, [0]);
  assert.deepEqual(game.players[COMPUTER].cards, ['AC', 'JH', '3D', '8C', '5S']);
  assert.equal(game.phase, 'bet');
});

test('only different cards of the hand can be replaced, and only when drawing', () => {
  const game = dealt();
  assert.throws(() => drawCards(game, [0]));
  checkRound(game);
  for (const bad of [[5], [-1], [1, 1]]) assert.throws(() => drawCards(game, bad));
  assert.equal(game.turn, YOU);
});

test('the better hand wins the pot at the showdown', () => {
  const game = dealt();
  checkRound(game);
  keepAll(game);
  raise(game);
  call(game);
  assert.deepEqual(game.result, { winner: YOU, pot: 30, folded: false });
  assert.deepEqual(money(game), [115, 85]);
  assert.equal(game.phase, 'deal');
  assert.equal(pot(game), 0);
});

test('equal hands split the pot', () => {
  const game = dealt({ computer: '7D 7C 2S 9H KH' });
  checkRound(game);
  keepAll(game);
  checkRound(game);
  assert.deepEqual(game.result, { winner: null, pot: 10, folded: false });
  assert.deepEqual(money(game), [100, 100]);
});

test('folding gives up the pot whatever the cards', () => {
  const game = dealt({ dealer: YOU });
  raise(game);
  fold(game);
  assert.deepEqual(game.result, { winner: COMPUTER, pot: 15, folded: true });
  assert.deepEqual(money(game), [95, 105]);
  assert.equal(game.phase, 'deal');
});

test('records the last action', () => {
  const game = dealt();
  const actions = [];
  const act = (action) => { action(game); actions.push(game.action); };
  for (const action of [call, raise, raise, call, (g) => drawCards(g, [1, 2]), (g) => drawCards(g, []), raise, fold]) act(action);
  assert.deepEqual(actions, [
    { player: YOU, type: 'check', amount: 0 },
    { player: COMPUTER, type: 'bet', amount: 5 },
    { player: YOU, type: 'raise', amount: 5 },
    { player: COMPUTER, type: 'call', amount: 5 },
    { player: YOU, type: 'draw', amount: 2 },
    { player: COMPUTER, type: 'draw', amount: 0 },
    { player: YOU, type: 'bet', amount: 10 },
    { player: COMPUTER, type: 'fold', amount: 0 },
  ]);
});

test('leaving loses progress from the first deal until the game is over', () => {
  const game = createGame();
  assert.equal(isActive(game), false);
  deal(game);
  assert.equal(isActive(game), true);
  assert.equal(isActive({ ...game, phase: 'gameOver' }), false);
});

test('random play always ends with one player holding all $200', () => {
  for (let seed = 0; seed < 100; seed++) {
    const rng = seededRng(seed);
    const game = createGame({ rng });
    for (let i = 0; game.phase !== 'gameOver'; i++) {
      assert.ok(i < 20000, `seed ${seed} ends`);
      if (game.phase === 'deal') deal(game);
      else if (game.phase === 'draw') drawCards(game, [0, 1, 2, 3, 4].filter(() => rng() < 0.5));
      else if (canRaise(game) && rng() < 0.4) raise(game);
      else if (canFold(game) && rng() < 0.2) fold(game);
      else call(game);
      assert.equal(money(game)[0] + money(game)[1] + pot(game), 200);
      assert.ok(money(game).every((amount) => amount >= 0 && amount % 5 === 0));
    }
    assert.deepEqual(money(game).sort((a, b) => a - b), [0, 200]);
  }
});
