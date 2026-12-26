import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOTS, compareLots, compareNaturals, createGame, deal, declare, findNatural, isActive, isInOrder, setHands, settle, sortHand,
} from '../../pusoy/src/game.js';
import { makeDeck, seededRng } from '../../deck.js';

const cards = (text) => text.split(' ');
/** Splits 13 cards, given as front / middle / back. */
const split = (text) => Object.fromEntries(text.split(' / ').map((hand, i) => [LOTS[i], cards(hand)]));
const all = (hands) => LOTS.flatMap((lot) => hands[lot]);
const money = (game) => game.players.map((player) => player.money);

// Four hands of one deck, each beating the next in every lot.
const BEST = split('KS KH 2C / 7S 7H 7D 4C 5C / 9S 9H 9D 2D 2H');
const GOOD = split('JS JH 3C / QS QH TS TH 5D / 3S 4S 5S 6S 8S');
const FAIR = split('AH QD 8C / JD JC 3D 4D 6H / AS AD KD 8D 9C');
const POOR = split('TD 6D 5H / QC TC 8H 7C 6C / AC KC 4H 3H 2S');

/** Deals known hands to the four players. */
function dealt(hands, amounts = [100, 100, 100, 100]) {
  const game = createGame({ rng: seededRng(1) });
  game.players.forEach((player, i) => { player.money = amounts[i]; });
  const dealing = hands.map(all);
  deal(game, dealing[0].flatMap((_, i) => dealing.map((hand) => hand[i])).reverse());
  return game;
}
const play = (game, hands) => hands.forEach((hand, seat) => setHands(game, seat, hand));

test('the sample hands are one deck', () => {
  assert.deepEqual([BEST, GOOD, FAIR, POOR].flatMap(all).sort(), makeDeck().sort());
});

test('each of four players gets 13 cards', () => {
  const game = createGame({ rng: seededRng(3) });
  assert.equal(isActive(game), false);
  deal(game);
  assert.equal(game.phase, 'arrange');
  assert.equal(isActive(game), true);
  assert.deepEqual(game.players.map((player) => player.cards.length), [13, 13, 13, 13]);
  assert.deepEqual(game.players.flatMap((player) => player.cards).sort(), makeDeck().sort());
  assert.throws(() => deal(game));
});

test('hands sort from high to low, then by suit', () => {
  assert.deepEqual(sortHand(cards('2S AH TD AS 2C')), cards('AS AH TD 2S 2C'));
});

test('no hand may beat the one behind it', () => {
  for (const hands of [BEST, GOOD, FAIR, POOR]) assert.equal(isInOrder(hands), true);
  assert.equal(isInOrder(split('2S 2H 3C / AS KH 9D 7C 5C / 9S 9H 9D 2D 3H')), false, 'front beats middle');
  assert.equal(isInOrder(split('KS QH 2C / 9S 9H 9D 2D 2H / 7S 7H 7D 4C 5C')), false, 'middle beats back');
  assert.equal(isInOrder(split('KS KH QC / KD KC QD 3C 2C / 7S 7H 7D 4C 5C')), true, 'more kickers win');
  assert.equal(isInOrder(split('KS KH AC / KD KC QD 3C 2C / 7S 7H 7D 4C 5C')), false, 'kickers count');
  assert.equal(isInOrder(split('2S 2H 3C / 4S 5H 6D 7C 8C / 4D 5C 6H 7S 8D')), true, 'equal hands');
});

test('three cards make no straight or flush in front', () => {
  assert.equal(isInOrder(split('2S 3S 4S / 9H 7D 5C 3C 2D / KS KH 9D 7C 5D')), true);
});

test('hands must use the cards dealt, in the right sizes and order, once', () => {
  const game = dealt([GOOD, FAIR, POOR, BEST]);
  assert.throws(() => setHands(game, 0, FAIR), 'another player\'s cards');
  assert.throws(() => setHands(game, 0, { ...GOOD, front: GOOD.front.slice(1) }));
  assert.throws(() => setHands(game, 0, { ...GOOD, front: ['JS', 'JS', '3C'] }));
  assert.throws(() => setHands(game, 0, { ...GOOD, middle: GOOD.back, back: GOOD.middle }));
  setHands(game, 0, GOOD);
  assert.throws(() => setHands(game, 0, GOOD));
  assert.equal(game.phase, 'arrange');
});

test('each hand won earns a unit from each rival', () => {
  const game = dealt([GOOD, FAIR, POOR, BEST]);
  assert.deepEqual(LOTS.map((lot) => Math.sign(compareLots(GOOD, FAIR)[lot])), [1, 1, 1]);
  play(game, [GOOD, FAIR, POOR, BEST]);
  // GOOD's flush loses to the full house, so BEST wins everything.
  assert.deepEqual(game.result.units, [3, -3, -9, 9]);
  assert.deepEqual(game.result.payments, [15, -15, -45, 45]);
  assert.deepEqual(money(game), [115, 85, 55, 145]);
  assert.equal(game.phase, 'deal');
});

test('lots are won separately, and equal hands earn nothing', () => {
  const a = split('AS KH 2C / 9S 9H 4D 3C 2D / 4S 5S 6D 7D 8D');
  const b = split('AH KD 2S / TS TH 4C 3H 2H / 3S 4H 5H 6C 7H');
  assert.deepEqual(LOTS.map((lot) => Math.sign(compareLots(a, b)[lot])), [0, -1, 1]);
});

test('a player pays no more than they have, and the game ends when one has nothing', () => {
  const game = dealt([GOOD, FAIR, POOR, BEST], [100, 100, 20, 180]);
  play(game, [GOOD, FAIR, POOR, BEST]);
  // 15 + 20 is paid, and shared in proportion to 15 and 45 won.
  assert.deepEqual(game.result.payments, [8, -15, -20, 27]);
  assert.deepEqual(money(game), [108, 85, 0, 207]);
  assert.equal(game.phase, 'gameOver');
  assert.equal(isActive(game), false);
  assert.throws(() => deal(game));
});

test('settling never creates or loses money', () => {
  const rng = seededRng(5);
  for (let i = 0; i < 500; i++) {
    const units = Array.from({ length: 3 }, () => Math.floor(rng() * 20) - 10);
    units.push(-units.reduce((a, b) => a + b, 0));
    const amounts = units.map(() => 1 + Math.floor(rng() * 60));
    const payments = settle(units, amounts);
    assert.equal(payments.reduce((a, b) => a + b, 0), 0);
    payments.forEach((payment, seat) => {
      assert.ok(Number.isInteger(payment) && amounts[seat] + payment >= 0);
      assert.ok(units[seat] >= 0 ? payment >= 0 : payment <= 0);
    });
  }
});

const DRAGON = 'AS 2H 3D 4C 5S 6H 7D 8C 9S TH JD QC KS';
const FLUSHES = 'AS KS 9S 7S 5S AH JH 8H 6H 3H TD 4D 2D';
const STRAIGHTS = '9S 8H 7D 6C 5S 7H 6D 5C 4S 3H KS QH JD';
const SIX_PAIRS = 'AS AH KD KC 9S 9H 7D 7C 5S 5H 3D 3C 2S';

test('finds each natural', () => {
  for (const [hand, type, units] of [
    [DRAGON, 'dragon', 13], [FLUSHES, 'threeFlushes', 3], [STRAIGHTS, 'threeStraights', 3], [SIX_PAIRS, 'sixPairs', 3],
    ['AS 2S 3S 4S 5S 6S 7S 8S 9S TS JS QS KS', 'dragon', 13],
    ['AS KS 9S 7S 5S 4S 3S 2S QH JH 8H 6H 3H', 'threeFlushes', 3],
    ['AS KS QS 9S 8S 7S 5S 4S 3S 2S QH 8H 6H', 'threeFlushes', 3],
    ['AS AH AD AC 9S 9H 7D 7C 5S 5H 3D 3C 2S', 'sixPairs', 3],
    ['AS AH AD KC KS 9H 9D 7C 7S 5H 5D 3C 3S', 'sixPairs', 3],
    ['AS 2H 3D 4C 5S AH 2D 3C 4S 5H AD KC QS', 'threeStraights', 3],
    ['AS 2H 3D 4C 5S 6H 7D 8C 9S TH AH 2D 3C', 'threeStraights', 3],
  ]) {
    const natural = findNatural(cards(hand));
    assert.equal(natural?.type, type, hand);
    assert.equal(natural.units, units);
    assert.deepEqual(LOTS.map((lot) => natural.hands[lot].length), [3, 5, 5]);
    assert.deepEqual(all(natural.hands).sort(), cards(hand).sort());
  }
});

test('ordinary hands are no natural', () => {
  for (const hands of [BEST, GOOD, FAIR, POOR]) assert.equal(findNatural(all(hands)), null);
  assert.equal(findNatural(cards('AS KS 9S 7S 5S QH JH 8H 6H TD 4D 2D AC')), null);
  assert.equal(findNatural(cards('AS AH KD KC 9S 9H 7D 7C 5S 5H 3D 4C 2S')), null);
});

test('a natural\'s straights and flushes are as high as possible from the back', () => {
  const ranks = (hand) => LOTS.map((lot) => sortHand(findNatural(cards(hand)).hands[lot]).map(([rank]) => rank).join(''));
  assert.deepEqual(ranks(STRAIGHTS), ['KQJ', '76543', '98765']);
  assert.deepEqual(ranks('AS KS 9S 7S 5S 4S 3S 2S QH JH 8H 6H 3H'), ['432', 'QJ863', 'AK975']);
});

test('naturals rank by type, then from the highest cards', () => {
  const natural = (hand) => findNatural(cards(hand));
  const ascending = [
    'KS KH QD QC 9S 9H 7D 7C 5S 5H 3D 3C AS', SIX_PAIRS, STRAIGHTS, 'TS 9H 8D 7C 6S 7H 6D 5C 4S 3H KS QH JD', FLUSHES, DRAGON,
  ].map(natural);
  for (const [i, low] of ascending.entries()) for (const high of ascending.slice(i + 1)) {
    assert.ok(compareNaturals(low, high) < 0, `${low.type} below ${high.type}`);
    assert.ok(compareNaturals(high, low) > 0);
  }
  assert.equal(compareNaturals(natural(DRAGON), natural('AH 2S 3C 4D 5H 6S 7C 8D 9H TS JC QD KH')), 0);
  assert.ok(compareNaturals(null, natural(SIX_PAIRS)) < 0);
  assert.equal(compareNaturals(null, null), 0);
});

/** Deals `hands` to the first players, and the rest of the deck in order. Those with naturals declare them. */
function playNaturals(...hands) {
  const rest = makeDeck().filter((card) => !hands.flat().includes(card));
  while (hands.length < 4) hands.push(rest.splice(0, 13));
  const game = createGame();
  deal(game, hands[0].flatMap((_, i) => hands.map((hand) => hand[i])).reverse());
  return game;
}

test('a declared natural beats every ordinary hand', () => {
  const game = dealt([GOOD, FAIR, POOR, BEST]);
  assert.throws(() => declare(game, 0), 'no natural');
  game.players[2].cards = cards(SIX_PAIRS);
  [0, 1, 3].forEach((seat) => setHands(game, seat, [GOOD, FAIR, null, BEST][seat]));
  declare(game, 2);
  // Without the natural: 3 - 3, -3 - 3, and 3 + 3.
  assert.deepEqual(game.result.units, [3 - 3 - 3, -3 - 3 - 3, 9, 3 + 3 - 3]);
  assert.equal(game.players[2].natural.type, 'sixPairs');
});

test('the higher of two naturals wins its full value', () => {
  const game = playNaturals(cards(DRAGON), cards('AH AD KH KD 9H 9D 7H 7C 5H 5D 3H 3C 2S'));
  game.players.forEach((player, seat) => {
    if (seat > 1) player.cards = [GOOD, FAIR].map(all)[seat - 2];
  });
  declare(game, 0);
  declare(game, 1);
  setHands(game, 2, GOOD);
  setHands(game, 3, FAIR);
  assert.deepEqual(game.result.units, [39, -13 + 6, -13 - 3 + 3, -13 - 3 - 3]);
});

test('a natural need not be declared', () => {
  const game = dealt([GOOD, FAIR, POOR, BEST]);
  game.players[2].cards = cards(SIX_PAIRS);
  setHands(game, 2, split('9S 9H 2S / KD KC 7D 7C 3D / AS AH 5S 5H 3C'));
  assert.equal(game.players[2].natural, null);
});
