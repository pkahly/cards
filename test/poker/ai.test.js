import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseBet, chooseDiscards, playTurn, winChance } from '../../poker/src/ai.js';
import { call, canFold, canRaise, createGame, deal, drawCards, fold, raise } from '../../poker/src/game.js';
import { seededRng } from '../../deck.js';

const [RIVAL, COMPUTER] = [0, 1];
const hand = (cards) => cards.split(' ');
const chance = (cards, options) => winChance(hand(cards), { rng: seededRng(1), ...options });

test('keeps made hands, groups, and four cards to a flush or open straight', () => {
  const discards = {
    '2S 3H 4D 5C 6S': [], '2S 3S 4S 5S 9S': [], '2S 2H 2D AC AS': [],
    '3S 3H 3D 3C 2S': [4],
    '9S 7H 9D KC 7S': [3],
    '7S 2H 7D 7C KS': [1, 4],
    'AS 7H 2D 7C KS': [0, 2, 4],
    '2S 9S KH 4S JS': [2],
    '5S KH 6D 7C 8S': [1],
    'AS 2H 3D 4C 9S': [1, 2, 3, 4], // needs a five exactly
    'QS JH 3D 8C 5S': [1, 2, 3, 4],
  };
  for (const [cards, expected] of Object.entries(discards)) assert.deepEqual(chooseDiscards(hand(cards)), expected, cards);
});

test('the chance of winning grows with the hand', () => {
  for (const options of [{ rivalDrew: null }, { rivalDrew: 3 }]) {
    const chances = ['QS JH 3D 8C 5S', '7S 7H 2D 9C KS', 'AS AH KD KC 4S', '2S 2H 2D AC AS'].map((cards) => chance(cards, options));
    assert.deepEqual(chances, chances.toSorted((a, b) => a - b));
    assert.ok(chances[0] < 0.4 && chances[3] > 0.9, String(chances));
  }
});

test('a rival who draws fewer cards or raises is stronger', () => {
  const trips = '7S 7H 7D 9C KS';
  assert.ok(chance(trips, { rivalDrew: 0 }) < 0.2);
  assert.ok(chance(trips, { rivalDrew: 3 }) > 0.8);
  const pair = 'JS JH 2D 9C KS';
  assert.ok(chance(pair, { rivalDrew: 3, rivalRaises: 2 }) < chance(pair, { rivalDrew: 3 }) - 0.1);
});

/** A game after the rival's last bet, with the computer to act on `cards`. */
function facingBet(cards, seed) {
  const game = createGame({ rng: seededRng(seed) });
  deal(game);
  call(game);
  call(game);
  drawCards(game, []);
  drawCards(game, []);
  game.players[RIVAL].drew = 3;
  game.players[COMPUTER].cards = hand(cards);
  raise(game);
  return game;
}

test('raises with a strong hand and folds a hopeless one', () => {
  for (let seed = 0; seed < 10; seed++) {
    assert.equal(chooseBet(facingBet('2S 2H 2D AC AS', seed)), raise);
    assert.equal(chooseBet(facingBet('2S 3H 4D 5C 7S', seed)), fold);
  }
});

test('sometimes bluffs, but usually checks a weak hand', () => {
  let bets = 0;
  for (let seed = 0; seed < 200; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    deal(game);
    call(game);
    call(game);
    drawCards(game, []);
    drawCards(game, []);
    game.players[RIVAL].drew = 3;
    game.players[COMPUTER].cards = hand('2S 3H 4D 5C 7S');
    call(game);
    if (chooseBet(game) === raise) bets++;
  }
  assert.ok(bets >= 5 && bets <= 50, `${bets} of 200`);
});

test('does not look at the rival\'s cards or the deck', () => {
  for (let seed = 0; seed < 20; seed++) {
    const [seen, hidden] = [0, 1].map(() => facingBet('JS JH 2D 9C KS', seed));
    Object.defineProperty(hidden.players[RIVAL], 'cards', { get() { throw new Error('peeked'); } });
    Object.defineProperty(hidden, 'deck', { get() { throw new Error('peeked'); } });
    assert.equal(chooseBet(hidden), chooseBet(seen));
  }
});

/** The computer's average profit per hand, in dollars, starting each hand with full stacks. */
function profit(rivalTurn, hands = 600) {
  const game = createGame({ rng: seededRng(7) });
  let total = 0;
  for (let i = 0; i < hands; i++) {
    for (const player of game.players) player.money = 100;
    deal(game);
    while (game.phase === 'bet' || game.phase === 'draw') {
      if (game.turn === COMPUTER) playTurn(game);
      else if (game.phase === 'draw') drawCards(game, chooseDiscards(game.players[RIVAL].cards));
      else rivalTurn(game);
    }
    total += game.players[COMPUTER].money - 100;
    game.phase = 'deal';
  }
  return total / hands;
}

const RIVALS = {
  'always calls': call,
  'always raises': (game) => (canRaise(game) ? raise : call)(game),
  'bets at random': (game) => {
    const roll = game.rng();
    if (roll < 0.3 && canRaise(game)) raise(game);
    else if (roll < 0.5 && canFold(game)) fold(game);
    else call(game);
  },
};
for (const [name, rivalTurn] of Object.entries(RIVALS)) {
  test(`beats a rival who ${name}`, () => {
    const average = profit(rivalTurn);
    assert.ok(average > 0.5, `$${average.toFixed(2)} a hand`);
  });
}
