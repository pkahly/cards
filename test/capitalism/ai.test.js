import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseGifts, choosePlay, playTurn } from '../../capitalism/src/ai.js';
import { canGive, createGame, deal, give, options, pass, play } from '../../capitalism/src/game.js';
import { seededRng } from '../../deck.js';

const cards = (text) => text.split(' ');

/** A round in play with these hands, where the first player is next, after a rival's play if there is one. */
function playing(hands, trick = null) {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  game.players.forEach((player, id) => { player.hand = cards(hands[id]); });
  return Object.assign(game, { turn: 0, trick: trick && { player: 5, cards: cards(trick) } });
}
const MANY = '3S 4S 5D 6D 7S 8H 9D TC';
const others = Array(5).fill(MANY);

test('goes out when it can', () => {
  assert.deepEqual(choosePlay(playing(['AC AD', ...others])), cards('AC AD'));
  assert.deepEqual(choosePlay(playing(['2D', ...others], 'AC AS')), ['2D']);
});

test('clears the pile with a 2 to go out next', () => {
  assert.deepEqual(choosePlay(playing(['2D 3C 3H', ...others], '9C')), ['2D']);
});

test('leads weak cards and keeps strong ones', () => {
  assert.ok(['3', '5'].includes(choosePlay(playing(['3H 5C KC AC 2D', ...others]))[0][0]));
});

test('follows without breaking up a set', () => {
  assert.deepEqual(choosePlay(playing(['7C 7H 8C QC QH QD', ...others], '6C')), ['8C']);
});

test('does not play a 2 that leaves it stuck with another', () => {
  assert.equal(choosePlay(playing(['2C 2D', ...others], '9C')), null);
});

test('passes when it cannot beat the last play', () => {
  const game = playing(['3H 4H 5H', ...others], 'AC');
  assert.equal(choosePlay(game), null);
  playTurn(game);
  assert.deepEqual([game.action.player, game.action.type], [0, 'pass']);
});

test('returns weak cards in the exchange, and keeps twos and sets', () => {
  assert.deepEqual(chooseGifts(cards('3C 4C 9C 9S 9H KC KS AC AD 2C 2D'), 2), cards('3C 4C'));
});

test('chooses the same play whatever the rivals hold', () => {
  const mine = '4C 6C 6H 8C TS KD 2D';
  const [low, high] = [['3S 4S', '5S 5D', '7S 7D', '8S 8D', '9S 9D'], ['2S 2H', 'AS AD', 'KS KH', 'QS QH', 'JS JH']];
  assert.deepEqual(choosePlay(playing([mine, ...low])), choosePlay(playing([mine, ...high])));
});

/** Plays the lowest cards it can, saving twos for when nothing else is possible. */
function simple(game) {
  if (game.phase === 'exchange') {
    const { hand } = game.players[game.turn];
    return give(game, [hand.slice(0, 1), hand.slice(0, 2)].find((some) => canGive(game, some)));
  }
  const [choice] = options(game);
  return choice ? play(game, choice) : pass(game);
}

test('places better than players of the lowest cards', () => {
  const rounds = 600;
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    const [game, me] = [createGame({ rng: seededRng(i + 1) }), i % 6];
    deal(game);
    while (game.phase === 'play') (game.turn === me ? playTurn : simple)(game);
    total += game.players[me].place;
  }
  assert.ok(total / rounds < 2.2, `average place ${total / rounds}, where 2.5 is even`);
});

test('plays whole games among itself', () => {
  const game = createGame({ rng: seededRng(3) });
  for (let round = 0; round < 100; round++) {
    deal(game);
    for (let moves = 0; game.phase !== 'deal'; moves++) {
      assert.ok(moves < 500);
      playTurn(game);
    }
  }
  assert.equal(game.rounds, 100);
});
