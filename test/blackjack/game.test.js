import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canDouble, canSplit, changeBet, createGame, deal, dealerStep, double, handValue, hit, isActive, maxBet, split, stand,
} from '../../blackjack/src/game.js';
import { seededRng } from '../../deck.js';

/** Deals a hand from a shoe listed in dealing order: player, dealer, player, dealer's hole card, then later cards. */
function dealt(cards, { money = 100, bet = 10 } = {}) {
  const game = createGame();
  game.money = money;
  game.bet = bet;
  deal(game, cards.split(' ').reverse());
  return game;
}

function finish(game) {
  while (game.phase === 'dealer') dealerStep(game);
  return game;
}

const results = (game) => game.hands.map(({ result }) => result);

test('hand values count an ace as 11 unless that would bust', () => {
  const cases = { 'AS KD': 21, 'AS 6D': 17, 'AS 6D TC': 17, 'AS AD': 12, 'AS AD 9C': 21, 'KS QD 2C': 22, 'TS JD': 20 };
  for (const [cards, value] of Object.entries(cases)) assert.equal(handValue(cards.split(' ')), value, cards);
});

test('starts with $100 and a $5 bet', () => {
  const game = createGame();
  assert.equal(game.money, 100);
  assert.equal(game.bet, 5);
  assert.equal(game.phase, 'bet');
});

test('bets change in steps of $5 between $5 and the player\'s money', () => {
  const game = createGame();
  assert.throws(() => changeBet(game, -5));
  changeBet(game, 5);
  assert.equal(game.bet, 10);
  assert.throws(() => changeBet(game, 3));
  changeBet(game, 90);
  assert.equal(game.bet, 100);
  assert.throws(() => changeBet(game, 5));
  assert.equal(game.bet, 100);
});

test('the highest bet is a multiple of $5', () => {
  const game = createGame();
  game.money = 107.5;
  assert.equal(maxBet(game), 105);
});

test('dealing shuffles six decks and takes the bet', () => {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  assert.equal(game.money, 95);
  assert.equal(game.hands.length, 1);
  assert.equal(game.hands[0].cards.length, 2);
  assert.equal(game.dealer.length, 2);
  const cards = [...game.shoe, ...game.hands[0].cards, ...game.dealer];
  assert.equal(cards.length, 312);
  assert.equal(cards.filter((card) => card === 'AS').length, 6);
});

test('cards are dealt alternately and the dealer hides the second', () => {
  const game = dealt('TS 9D 8C 7H');
  assert.deepEqual(game.hands[0].cards, ['TS', '8C']);
  assert.deepEqual(game.dealer, ['9D', '7H']);
  assert.equal(game.holeUp, false);
  assert.equal(game.phase, 'play');
});

test('the bet cannot change, nor cards be dealt, during a hand', () => {
  const game = dealt('TS 9D 8C 7H');
  assert.throws(() => changeBet(game, 5));
  assert.throws(() => deal(game));
});

test('the dealer turns over the hole card, then draws one card a step up to 17', () => {
  const game = dealt('TS 9D 8C 2H 3S 4C');
  stand(game);
  assert.equal(game.phase, 'dealer');
  dealerStep(game);
  assert.equal(game.holeUp, true);
  assert.equal(game.dealer.length, 2);
  dealerStep(game);
  assert.equal(game.dealer.length, 3);
  dealerStep(game);
  assert.equal(game.dealer.length, 4);
  assert.equal(handValue(game.dealer), 18);
  dealerStep(game);
  assert.equal(game.phase, 'bet');
  assert.deepEqual(results(game), ['push']);
  assert.equal(game.money, 100);
});

test('the dealer stands on a soft 17', () => {
  const game = dealt('TS AD 8C 6H 5S');
  stand(game);
  finish(game);
  assert.equal(game.dealer.length, 2);
  assert.deepEqual(results(game), ['win']);
});

test('a win pays the bet, and a loss takes it', () => {
  const win = dealt('TS TD TC 8H');
  stand(win);
  finish(win);
  assert.equal(win.money, 110);
  assert.equal(win.net, 10);
  const loss = dealt('TS TD 8C TH');
  stand(loss);
  finish(loss);
  assert.deepEqual(results(loss), ['lose']);
  assert.equal(loss.money, 90);
  assert.equal(loss.net, -10);
});

test('the player wins when the dealer busts', () => {
  const game = dealt('TS TD 2C 6H TC');
  stand(game);
  finish(game);
  assert.deepEqual(results(game), ['win']);
});

test('busting loses without the dealer drawing', () => {
  const game = dealt('TS TD 6C 2H TC 5D');
  hit(game);
  assert.equal(game.phase, 'dealer');
  finish(game);
  assert.deepEqual(results(game), ['bust']);
  assert.equal(game.dealer.length, 2);
  assert.equal(game.money, 90);
});

test('reaching 21 ends the player\'s turn', () => {
  const game = dealt('TS TD 6C 8H 5C');
  hit(game);
  assert.equal(game.phase, 'dealer');
  finish(game);
  assert.equal(game.money, 110);
});

test('blackjack pays 3 to 2 without the dealer drawing', () => {
  const game = dealt('AS TD KC 6H 5C', { bet: 5 });
  assert.equal(game.phase, 'dealer');
  finish(game);
  assert.deepEqual(results(game), ['blackjack']);
  assert.equal(game.dealer.length, 2);
  assert.equal(game.money, 107.5);
});

test('the dealer\'s blackjack ends the hand at once, and ties only with blackjack', () => {
  const loss = finish(dealt('TS AD TC KH'));
  assert.deepEqual(results(loss), ['lose']);
  const push = finish(dealt('AS AD TC KH'));
  assert.deepEqual(results(push), ['push']);
  assert.equal(push.money, 100);
});

test('doubling doubles the bet for exactly one more card', () => {
  const game = dealt('6S TD 5C 8H 9C');
  assert.equal(canDouble(game), true);
  double(game);
  assert.equal(game.money, 80);
  assert.equal(game.phase, 'dealer');
  finish(game);
  assert.equal(game.hands[0].cards.length, 3);
  assert.equal(game.money, 120);
  assert.equal(game.bet, 10, 'next bet unchanged');
});

test('doubling needs two cards and enough money', () => {
  const later = dealt('2S TD 3C 8H 2C');
  hit(later);
  assert.equal(canDouble(later), false);
  assert.throws(() => double(later));
  assert.equal(canDouble(dealt('6S TD 5C 8H', { money: 15 })), false);
});

test('splitting a pair plays two hands, each with its own bet', () => {
  const game = dealt('8S TD 8C 7H 3C TH TC');
  assert.equal(canSplit(game), true);
  split(game);
  assert.equal(game.money, 80);
  assert.deepEqual(game.hands.map(({ cards }) => cards), [['8S', '3C'], ['8C', 'TH']]);
  assert.equal(game.active, 0);
  double(game);
  assert.equal(game.active, 1);
  stand(game);
  finish(game);
  // 21 for $20 and 18 for $10 against 17.
  assert.deepEqual(results(game), ['win', 'win']);
  assert.equal(game.money, 130);
});

test('only one pair of the same rank can be split, with enough money', () => {
  assert.equal(canSplit(dealt('KS TD QC 7H')), false);
  assert.equal(canSplit(dealt('8S TD 8C 7H', { money: 15 })), false);
  const game = dealt('8S TD 8C 7H 8D 8H');
  split(game);
  assert.equal(canSplit(game), false);
  assert.throws(() => split(game));
});

test('split aces get one card each, and 21 is not blackjack', () => {
  const game = dealt('AS TD AC 8H KC 5H');
  split(game);
  assert.equal(game.phase, 'dealer');
  finish(game);
  assert.deepEqual(results(game), ['win', 'lose']);
  assert.equal(game.money, 100);
});

test('a split hand dealt 21 passes the turn on', () => {
  const game = dealt('TS 9D TC 8H AC 5H');
  split(game);
  assert.equal(game.active, 1);
});

test('the dealer still plays when only one split hand busts', () => {
  const game = dealt('8S TD 8C 2H TC TH TD 7C');
  split(game);
  hit(game);
  assert.equal(game.active, 1);
  stand(game);
  finish(game);
  assert.deepEqual(results(game), ['bust', 'lose']);
  assert.equal(game.dealer.length, 3);
});

test('the bet carries over, lowered to what the player can afford', () => {
  const same = dealt('TS TD 8C TH');
  stand(same);
  assert.equal(finish(same).bet, 10);
  const lower = dealt('TS TD 8C TH', { money: 22.5, bet: 15 });
  stand(lower);
  finish(lower);
  assert.equal(lower.money, 7.5);
  assert.equal(lower.bet, 5);
});

test('the game ends when the player cannot afford the lowest bet', () => {
  const game = dealt('TS TD 8C TH', { money: 12.5 });
  stand(game);
  finish(game);
  assert.equal(game.money, 2.5);
  assert.equal(game.phase, 'gameOver');
  assert.throws(() => deal(game));
});

test('a game is active from the first deal until the money runs out', () => {
  const game = createGame();
  assert.equal(isActive(game), false);
  changeBet(game, 5);
  assert.equal(isActive(game), false);
  deal(game, ['TH', '8C', 'TD', 'TS']);
  assert.equal(isActive(game), true);
  stand(game);
  finish(game);
  assert.equal(isActive(game), true, 'between hands');
  const broke = dealt('TS TD 8C TH', { money: 10 });
  stand(broke);
  assert.equal(isActive(finish(broke)), false);
});

test('money is conserved over many random hands', () => {
  const rng = seededRng(7);
  const game = createGame({ rng });
  for (let i = 0; i < 2000 && game.phase !== 'gameOver'; i++) {
    const before = game.money;
    deal(game);
    while (game.phase === 'play') {
      const moves = [hit, stand, ...(canDouble(game) ? [double] : []), ...(canSplit(game) ? [split] : [])];
      moves[Math.floor(rng() * moves.length)](game);
    }
    finish(game);
    assert.equal(game.money, before + game.net);
    assert.ok(game.money >= 0);
    assert.ok(game.hands.every(({ result }) => result));
    game.money = Math.max(game.money, 100);
    if (game.phase === 'gameOver') game.phase = 'bet';
    game.bet = 5;
  }
});
