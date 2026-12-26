import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beats, canPass, canPlay, createGame, deal, isActive, pass, play, playName, playsIn, options, sortHand,
} from '../../pusoy-dos/src/game.js';
import { makeDeck, seededRng, shuffle } from '../../deck.js';

const cards = (text) => text.split(' ').filter(Boolean);
const money = (game) => game.players.map((player) => player.money);

/** A game in play with these hands, where the player at `turn` leads. */
function playing(hands, turn = 0) {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  game.players.forEach((player, seat) => { player.hand = cards(hands[seat]); });
  return Object.assign(game, { turn, opening: false });
}

/** Asserts that each play beats all those before it. */
function assertAscending(texts) {
  const plays = texts.map(cards);
  plays.forEach((a, i) => plays.forEach((b, j) => assert.equal(beats(a, b), i > j, `${a} against ${b}`)));
}

test('hands are sorted from the 3 of clubs to the 2 of diamonds', () => {
  assert.deepEqual(sortHand(cards('2D AS 3H 2C 3D TC 3C 3S')), cards('3C 3S 3H 3D TC AS 2C 2D'));
});

test('single cards rank by rank, then suit', () => {
  assertAscending(['3C', '3S', '3H', '3D', '4C', 'TD', 'JC', 'KD', 'AC', 'AD', '2C', '2D']);
});

test('pairs rank by rank, then their higher suit', () => {
  assertAscending(['3C 3S', '9S 9H', '9C 9D', 'AS AH', '2C 2S', '2H 2D']);
});

test('threes rank by rank', () => {
  assertAscending(['3C 3S 3H', 'KC KS KD', 'AC AS AH', '2C 2S 2H']);
});

test('five cards rank by type, then within it', () => {
  assertAscending([
    // Straights by their top card and its suit, with twos low and aces at either end.
    'AD 2D 3D 4D 5C', 'AC 2S 3S 4S 5H', '2D 3C 4C 5C 6C', '3C 4D 5D 6D 7S', 'TD JD QD KD AC', 'TC JC QC KC AS',
    // Flushes by suit, then their top card, with twos high.
    '4C 6C 8C AC 2C', '3S 4S 5S 6S 8S', '3H 4H 5H 6H AH', '3H 4H 5H 8H 2H', '3D 4D 5D 6D 8D',
    // Full houses and fours by the repeated rank.
    '3C 3S 3H 2C 2D', 'AC AS AH 3C 3D', '2C 2S 2H 3C 3S',
    '3C 3S 3H 3D 2C', 'AC AS AH AD 3C', '2C 2S 2H 2D 3C',
    // Straight flushes like straights.
    'AD 2D 3D 4D 5D', '9C TC JC QC KC', '9S TS JS QS KS', 'TC JC QC KC AC', 'TD JD QD KD AD',
  ]);
});

test('only plays of the same number of cards compare', () => {
  assert.equal(beats(cards('2D'), cards('3C 3S')), false);
  assert.equal(beats(cards('2C 2S 2H 2D 3C'), cards('3C')), false);
});

test('other combinations are not plays', () => {
  const hand = 'AS 2S 3C 3S 3H 3D 4D QH KH';
  for (const text of ['', '3C 4D', '3C 3S 4D', '3C 3S 3H 3D', '3C 3S 3H 4D QH', '3C 3S 4D QH QS', 'QH KH AS 2S 3C', '3C 3S 3H 3D 4D QH']) {
    assert.equal(canPlay(playing([hand, '4C', '4S', '4H']), cards(text)), false, text);
  }
});

test('plays have names', () => {
  assert.deepEqual(['2D', '9C 9S', 'TC TS TH', '3C 4C 5C 6C 7D', '3H 4H 5H 8H 2H', '3C 3S 3H 2C 2D', '9C 9S 9H 9D 3C', 'TD JD QD KD AD'].map((text) => playName(cards(text))), [
    '2 of diamonds', 'pair of 9s', 'three 10s', 'straight to the 7', 'flush of hearts', 'full house, 3s over 2s', 'four 9s', 'royal flush',
  ]);
});

test('lists every play in a hand', () => {
  assert.deepEqual(playsIn(cards('3C 3S 3H 4D')).map((play) => play.join(' ')).sort(),
    ['3C', '3C 3H', '3C 3S', '3C 3S 3H', '3H', '3S', '3S 3H', '4D']);
  assert.equal(playsIn(cards('3C 4C 5C 6C 7D')).filter((play) => play.length === 5).length, 1);
});

test('dealing gives everyone 13 cards, and the 3 of clubs leads', () => {
  for (let seed = 1; seed < 10; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    assert.equal(game.phase, 'deal');
    deal(game);
    assert.equal(game.phase, 'play');
    assert.deepEqual(game.players.map(({ hand }) => hand.length), [13, 13, 13, 13]);
    assert.deepEqual(game.players.flatMap(({ hand }) => hand).sort(), makeDeck().sort());
    assert.ok(game.players[game.turn].hand.includes('3C'));
    assert.throws(() => deal(game));
  }
});

test('the first play of a hand includes the 3 of clubs', () => {
  const game = playing(['3C 3S 4D', '4C 5C', '4S 5S', '4H 5H']);
  game.opening = true;
  assert.equal(canPlay(game, cards('4D')), false);
  assert.throws(() => play(game, cards('4D')));
  assert.deepEqual(options(game).map((option) => option.length).sort(), [1, 2]);
  play(game, cards('3C 3S'));
  assert.equal(game.opening, false);
  assert.deepEqual(game.players[0].hand, ['4D']);
});

test('each play must beat the last with as many cards', () => {
  const game = playing(['5C 6C', '4C 5D 5S 6S', '4S 7S', '4H 7H']);
  assert.equal(canPass(game), false, 'the leader must play');
  assert.throws(() => pass(game));
  play(game, ['5C']);
  assert.equal(game.turn, 1);
  assert.deepEqual(game.trick, { player: 0, cards: ['5C'] });
  assert.equal(canPlay(game, ['4C']), false);
  assert.equal(canPlay(game, cards('5S 5D')), false);
  assert.equal(canPlay(game, ['7S']), false, 'not their card');
  assert.deepEqual(options(game), [['5S'], ['5D'], ['6S']]);
  play(game, ['5D']);
  assert.deepEqual(game.trick, { player: 1, cards: ['5D'] });
});

test('a player who passed can play again, and the last to play leads after three passes', () => {
  const game = playing(['5C 9C 9S', '6C 8C', '4S 7S', '4H 7H']);
  play(game, ['5C']);
  pass(game);
  assert.deepEqual(game.action, { player: 1, type: 'pass' });
  assert.deepEqual(game.passed, [1]);
  play(game, ['7S']);
  pass(game);
  pass(game);
  play(game, ['8C']);
  assert.deepEqual(game.passed, [3, 0]);
  pass(game);
  pass(game);
  assert.notEqual(game.trick, null);
  pass(game);
  assert.equal(game.turn, 1);
  assert.equal(game.trick, null);
  assert.deepEqual(game.passed, []);
  assert.equal(canPass(game), false);
  assert.equal(canPlay(game, ['6C']), true);
});

test('the first player with no cards wins $5 from each rival', () => {
  const game = playing(['5C', '6C', '7C', '8C']);
  play(game, ['5C']);
  assert.equal(game.phase, 'deal');
  assert.deepEqual(game.result, { winner: 0, deuces: 0, payments: [15, -5, -5, -5] });
  assert.deepEqual(money(game), [115, 95, 95, 95]);
  assert.throws(() => pass(game));
  deal(game);
  assert.equal(game.result, null);
  assert.equal(game.trick, null);
});

test('each 2 in the last play doubles the payment', () => {
  for (const [hand, deuces, each] of [['2C', 1, 10], ['2C 2D', 2, 20], ['2C 2S 2D', 3, 40], ['2C 2S 2H 2D 3S', 4, 80]]) {
    const game = playing(['6C', hand, '7C', '8C'], 1);
    play(game, cards(hand));
    assert.deepEqual(game.result, { winner: 1, deuces, payments: [-each, 3 * each, -each, -each] });
  }
});

test('nobody pays more than their money, and the game ends when a player has none', () => {
  const game = playing(['2C', '6C', '7C', '8C']);
  game.players[1].money = 5;
  play(game, ['2C']);
  assert.deepEqual(game.result.payments, [25, -5, -10, -10]);
  assert.equal(game.phase, 'gameOver');
  assert.throws(() => deal(game));
});

test('a game is active from the first deal until it ends', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.equal(isActive(game), false);
  deal(game);
  assert.equal(isActive(game), true);
  game.phase = 'gameOver';
  assert.equal(isActive(game), false);
});

test('random games keep every card and dollar', () => {
  const rng = seededRng(7);
  for (let i = 0; i < 40; i++) {
    const game = createGame({ rng });
    deal(game);
    const played = [];
    while (game.phase === 'play') {
      const choices = options(game);
      if (canPass(game) && (choices.length === 0 || rng() < 0.3)) pass(game);
      else {
        const [choice] = shuffle(choices, rng);
        play(game, choice);
        played.push(...choice);
      }
      assert.deepEqual([...played, ...game.players.flatMap(({ hand }) => hand)].sort(), makeDeck().sort());
    }
    assert.equal(money(game).reduce((a, b) => a + b), 400);
    assert.equal(game.players[game.result.winner].hand.length, 0);
  }
});
