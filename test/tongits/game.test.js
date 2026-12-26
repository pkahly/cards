import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrange, callDraw, canCallDraw, canLayOff, canTongit, challenge, createGame, deal, discard, drawStock, fold, isActive, isMeld,
  layOff, meld, takeDiscard, takeOptions, tongit,
} from '../../tongits/src/game.js';
import { makeDeck, seededRng } from '../../deck.js';

const [YOU, RIGHT, LEFT] = [0, 1, 2];
const cards = (text) => text.split(' ').filter(Boolean);
/** Hands with no melds. */
const JUNK = ['2S 4H 6D 8C TS QH', '2C 4D 6S 8H TD QC', '2H 4C 6H 8S TC QD'];

/** Sets up a turn. `melds` lists each player's melds, and the last of `discards` and of `stock` are next. */
function playing({
  hands = JUNK, melds = [[], [], []], discards = '3S', stock = 'JS JH JC', turn = YOU, phase = 'draw', money = [90, 90, 90], pot = 30, lastWinner = null,
} = {}) {
  const game = createGame({ rng: seededRng(1) });
  Object.assign(game, { phase, turn, pot, lastWinner, hands: 1, stock: cards(stock), discards: cards(discards) });
  game.players.forEach((player, i) => Object.assign(player, {
    hand: cards(hands[i]),
    money: money[i],
    melds: melds[i].map((text) => ({ cards: cards(text), hidden: false, added: [] })),
  }));
  return game;
}
const money = (game) => game.players.map((player) => player.money);
const meldCards = (game, player) => game.players[player].melds.map((m) => m.cards.join(' '));

test('melds are sets of 3 or 4 and runs of 3 or more in one suit, with low aces', () => {
  for (const good of ['7S 7H 7D', '7S 7H 7D 7C', '4H 5H 6H', '6H 4H 5H', 'AS 2S 3S', '8D 9D TD JD QD KD']) assert.equal(isMeld(cards(good)), true, good);
  for (const bad of ['', '7S', '7S 7H', '4H 5H', '4H 5H 7H', '4H 5H 6D', 'QS KS AS', 'KS AS 2S', '7S 7H 7D 8D']) assert.equal(isMeld(cards(bad)), false, bad);
});

test('a hand is arranged to leave the fewest points', () => {
  const points = {
    'AS 5H KD': 16,
    'TS JH QD KC': 40,
    '7S 7H 7D 2C': 2,
    '7S 7H 7D 8D 9D': 14, // the set, not the run
    '7S 7H 7D 7C 8D 9D': 0, // the seven of diamonds joins the run
    '3H 4H 5H 6H 6S 6D': 0,
    'AS 2S 3S 4S 4H 4D 4C': 0,
    '': 0,
  };
  for (const [hand, expected] of Object.entries(points)) {
    const { melds, loose, points: actual } = arrange(cards(hand));
    assert.equal(actual, expected, hand);
    assert.ok(melds.every(isMeld));
    assert.deepEqual([...melds.flat(), ...loose].sort(), cards(hand).sort());
  }
});

test('the dealer gets 13 cards, the others 12, and everyone puts $10 in the side pot', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.equal(isActive(game), false);
  assert.deepEqual(money(game), [100, 100, 100]);
  deal(game);
  assert.equal(isActive(game), true);
  assert.equal(game.phase, 'play');
  assert.equal(game.turn, game.dealer);
  assert.deepEqual(game.players.map(({ hand }) => hand.length), [0, 1, 2].map((i) => (i === game.dealer ? 13 : 12)));
  assert.equal(game.stock.length, 15);
  assert.equal(game.pot, 30);
  assert.deepEqual(money(game), [90, 90, 90]);
  assert.deepEqual([...game.players.flatMap(({ hand }) => hand), ...game.stock].sort(), makeDeck().sort());
  assert.throws(() => deal(game));
});

test('any player can be the first dealer', () => {
  const dealers = new Set(Array.from({ length: 30 }, (_, seed) => createGame({ rng: seededRng(seed) }).dealer));
  assert.deepEqual([...dealers].sort(), [0, 1, 2]);
});

test('a turn is a draw, then a discard, and passes to the right', () => {
  const game = playing();
  assert.throws(() => discard(game, '2S'));
  drawStock(game);
  assert.equal(game.players[YOU].hand.at(-1), 'JC');
  assert.throws(() => drawStock(game));
  assert.throws(() => discard(game, '3D'));
  discard(game, 'QH');
  assert.equal(game.discards.at(-1), 'QH');
  assert.equal(game.players[YOU].hand.includes('QH'), false);
  assert.deepEqual([game.phase, game.turn], ['draw', RIGHT]);
  for (const next of [LEFT, YOU]) {
    drawStock(game);
    discard(game, game.players[game.turn].hand[0]);
    if (game.phase === 'draw') assert.equal(game.turn, next);
  }
});

test('the discard can only be taken into a new meld, which is exposed', () => {
  const game = playing({ hands: ['5H 6H 8H 7S 7D 2C KD', ...JUNK.slice(1)], discards: '9S 7H' });
  const options = takeOptions(game).map((option) => option.toSorted().join(' ')).sort();
  assert.deepEqual(options, ['5H 6H', '5H 6H 8H', '6H 8H', '7D 7S']);
  assert.throws(() => takeDiscard(game, cards('5H 2C')));
  takeDiscard(game, cards('5H 6H 8H'));
  assert.deepEqual(meldCards(game, YOU), ['5H 6H 7H 8H']);
  assert.deepEqual(game.discards, ['9S']);
  assert.equal(game.phase, 'play');
  assert.deepEqual(game.players[YOU].hand.toSorted(), cards('2C 7D 7S KD'));
});

test('the discard cannot be taken to lay it off', () => {
  const game = playing({ melds: [['5H 6H 7H'], [], []], discards: '8H' });
  assert.deepEqual(takeOptions(game), []);
});

test('melding is optional, and four of a kind from the hand is laid face down', () => {
  const game = playing({ hands: ['9S 9H 9D 9C 3H 4H 5H 2C KD', ...JUNK.slice(1)], phase: 'play' });
  assert.throws(() => meld(game, cards('3H 4H')));
  assert.throws(() => meld(game, cards('JS JH JD')));
  meld(game, cards('9S 9H 9D 9C'));
  meld(game, cards('5H 3H 4H'));
  assert.deepEqual(meldCards(game, YOU), ['9S 9H 9D 9C', '3H 4H 5H']);
  assert.deepEqual(game.players[YOU].melds.map(({ hidden }) => hidden), [true, false]);
  discard(game, 'KD');
  assert.equal(game.phase, 'draw');
});

test('four of a kind made with the discard is not hidden', () => {
  const game = playing({ hands: ['9S 9H 9D 2C KD', ...JUNK.slice(1)], discards: '9C' });
  takeDiscard(game, cards('9S 9H 9D'));
  assert.equal(game.players[YOU].melds[0].hidden, false);
});

test('cards can be laid off on any meld, without opening', () => {
  const game = playing({ hands: ['8H 9H 7C 2C 5C', ...JUNK.slice(1)], melds: [[], ['5H 6H 7H'], ['7S 7D 7H']], phase: 'play' });
  const [[run], [set]] = [RIGHT, LEFT].map((i) => game.players[i].melds);
  assert.equal(canLayOff(game, cards('9H'), run), false);
  assert.equal(canLayOff(game, [], run), false);
  assert.throws(() => layOff(game, cards('9H'), run));
  layOff(game, cards('9H 8H'), run);
  layOff(game, cards('7C'), set);
  assert.deepEqual(run.cards, cards('5H 6H 7H 8H 9H'));
  assert.deepEqual(run.added.toSorted(), cards('8H 9H'));
  assert.equal(set.cards.length, 4);
  assert.equal(game.players[YOU].melds.length, 0);
});

test('Draw can be called by an opened player before drawing', () => {
  assert.equal(canCallDraw(playing()), false);
  const game = playing({ melds: [['5H 6H 7H'], [], []] });
  assert.equal(canCallDraw(game), true);
  drawStock(game);
  assert.equal(canCallDraw(game), false);
  assert.throws(() => callDraw(game));
});

test('laying off on a meld stops its owner calling Draw for one turn', () => {
  const game = playing({ hands: ['4S 8H 2C KD QC', '9H 2D TD 3C', '2H 4C 6C'], melds: [['5H 6H 7H'], [], []], stock: '3D 4D 5D 6D JS JD JC' });
  const turn = (card, laidOff) => {
    drawStock(game);
    if (laidOff) layOff(game, [laidOff], game.players[YOU].melds[0]);
    discard(game, card);
  };
  turn('KD', '8H'); // on your own meld
  turn('TD');
  turn('6C');
  assert.equal(canCallDraw(game), false);
  turn('QC');
  turn('2D', '9H'); // by a rival
  turn('4C');
  assert.equal(canCallDraw(game), false);
  drawStock(game);
  discard(game, '4S');
  Object.assign(game, { turn: YOU, phase: 'draw' });
  assert.equal(canCallDraw(game), true);
});

test('Draw wins at once if nobody else has opened, and they are burned', () => {
  const game = playing({ hands: ['KD', ...JUNK.slice(1)], melds: [['5H 6H 7H'], [], []] });
  callDraw(game);
  const { winner, type, challenged, payments } = game.result;
  assert.deepEqual([winner, type, challenged, payments], [YOU, 'draw', false, [20, -10, -10]]);
  assert.deepEqual(money(game), [110, 80, 80]);
  assert.equal(game.dealer, YOU);
  assert.equal(game.phase, 'deal');
});

const OPENED = [['5H 6H 7H'], ['9S 9H 9D'], ['KS KH KC']];

test('rivals who have opened fold or challenge in turn', () => {
  const game = playing({ hands: ['2S', '3S', '4S'], melds: OPENED });
  callDraw(game);
  assert.deepEqual([game.phase, game.turn], ['respond', RIGHT]);
  assert.throws(() => drawStock(game));
  fold(game);
  assert.equal(game.turn, LEFT);
  fold(game);
  assert.deepEqual([game.result.winner, game.result.challenged, game.result.payments], [YOU, false, [10, -5, -5]]);
});

test('a player who has not opened cannot respond', () => {
  const game = playing({ hands: ['2S', '3S', '4S'], melds: [OPENED[0], [], OPENED[2]] });
  callDraw(game);
  assert.equal(game.turn, LEFT);
  challenge(game);
  assert.deepEqual(game.result.payments, [35, -20, -15]);
});

test('the lowest hand wins a challenge for three chips, ignoring anyone who folded', () => {
  const game = playing({ hands: ['5S', 'AS', '4S'], melds: OPENED });
  callDraw(game);
  fold(game);
  challenge(game);
  assert.equal(game.result.winner, LEFT);
  assert.deepEqual(game.result.payments, [-15, -15, 30]);
  assert.deepEqual(game.result.points, [5, 1, 4]);
});

test('challengers win ties, first the one to the right of the caller', () => {
  const respond = (hands, responses) => {
    const game = playing({ hands, melds: OPENED });
    callDraw(game);
    for (const response of responses) response(game);
    return game.result.winner;
  };
  assert.equal(respond(['4S', '4H', '4D'], [challenge, challenge]), RIGHT);
  assert.equal(respond(['4S', '4H', '4D'], [fold, challenge]), LEFT);
  assert.equal(respond(['4S', '5H', '4D'], [challenge, challenge]), LEFT);
  assert.equal(respond(['3S', '4H', '4D'], [challenge, challenge]), YOU);
});

test('Tongit needs every card in melds, and wins three chips', () => {
  const game = playing({ hands: ['3H 4H 5H TS JS QS 2C', ...JUNK.slice(1)], phase: 'play', melds: [[], ['9S 9H 9D'], []] });
  assert.equal(canTongit(game), false);
  assert.throws(() => tongit(game));
  game.players[YOU].hand.pop();
  assert.equal(canTongit(game), true);
  tongit(game);
  assert.deepEqual([game.result.type, game.result.winner, game.result.payments], ['tongit', YOU, [35, -15, -20]]);
});

test('a discard, meld or layoff that leaves no loose cards wins by Tongit', () => {
  const win = (hand, act, melds = [[], ['5H 6H 7H'], []]) => {
    const game = playing({ hands: [hand, ...JUNK.slice(1)], phase: 'play', melds });
    act(game);
    return game.result?.type;
  };
  assert.equal(win('TS JS QS 2C', (game) => discard(game, '2C')), 'tongit');
  assert.equal(win('2C', (game) => discard(game, '2C')), 'tongit');
  assert.equal(win('TS JS QS', (game) => meld(game, cards('TS JS QS'))), 'tongit');
  assert.equal(win('8H', (game) => layOff(game, ['8H'], game.players[RIGHT].melds[0])), 'tongit');
  assert.equal(win('TS JS QS 2C', (game) => discard(game, 'QS')), undefined);
});

test('the winner is paid for their own aces and secret fours', () => {
  const game = playing({
    hands: ['AC 2C 3C 8S 8H 8D 8C', 'AD 4S', '4C'],
    melds: [['2H 3H 4H'], ['AH KS KH'], ['9S 9H 9D']],
    phase: 'play',
  });
  const [mine] = game.players[YOU].melds;
  mine.cards.unshift('AH');
  mine.added.push('AH'); // laid off by a rival
  game.players[YOU].melds.push({ cards: cards('6S 6H 6D 6C'), hidden: true, added: [] });
  tongit(game);
  // Three for Tongit, one for the ace of clubs and six for two secret fours.
  assert.deepEqual(game.result.payments, [100, -50, -50]);
});

test('the lowest opened hand wins when the stock runs out', () => {
  const finish = (hands, melds = OPENED) => {
    const game = playing({ hands, melds, stock: 'KD' });
    drawStock(game);
    discard(game, 'KD');
    return game.result;
  };
  const { type, winner, points, payments } = finish(['5S 4C', 'AS 2D', '4S 7C'], [OPENED[0], [], OPENED[2]]);
  assert.deepEqual([type, winner, points, payments], ['count', YOU, [9, 3, 11], [15, -10, -5]]);
  assert.equal(finish(['4S', '4H', '4D']).winner, YOU, 'the last to draw wins ties');
  assert.equal(finish(['5S', '4H', '4D']).winner, RIGHT, 'then the next player');
});

test('nobody wins if nobody opened, and the dealer deals again', () => {
  const game = playing({ stock: 'KD', lastWinner: YOU });
  game.dealer = LEFT;
  drawStock(game);
  discard(game, 'KD');
  assert.equal(game.result.winner, null);
  assert.deepEqual(money(game), [90, 90, 90]);
  assert.deepEqual([game.pot, game.dealer, game.lastWinner, game.phase], [30, LEFT, null, 'deal']);
});

test('two wins in a row take the side pot, which otherwise grows', () => {
  const win = (lastWinner) => {
    const game = playing({ melds: [['5H 6H 7H'], [], []], lastWinner });
    callDraw(game);
    return game;
  };
  const first = win(RIGHT);
  assert.deepEqual([first.pot, first.result.pot, money(first)], [30, 0, [110, 80, 80]]);
  deal(first);
  assert.equal(first.pot, 60);
  const second = win(YOU);
  assert.deepEqual([second.pot, second.result.pot, money(second)], [0, 30, [140, 80, 80]]);
});

test('a player pays no more than they have, and the game ends when one has nothing', () => {
  const game = playing({ melds: [['5H 6H 7H'], [], []], money: [90, 5, 90] });
  callDraw(game);
  assert.deepEqual(game.result.payments, [15, -5, -10]);
  assert.equal(game.phase, 'gameOver');
  assert.deepEqual(money(game), [135, 0, 80], 'the side pot goes to the last winner');
  assert.equal(isActive(game), false);
  assert.throws(() => deal(game));
});

test('a player with less than the side pot share puts in what they have', () => {
  const game = createGame({ rng: seededRng(1) });
  game.players[LEFT].money = 5;
  deal(game);
  assert.deepEqual([game.pot, game.players[LEFT].money], [25, 0]);
});
