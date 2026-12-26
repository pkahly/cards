import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePlay, playTurn } from '../../pusoy-dos/src/ai.js';
import { createGame, deal, options, pass, play } from '../../pusoy-dos/src/game.js';
import { seededRng } from '../../deck.js';

const cards = (text) => text.split(' ');

/** A game in play with these hands, where the first player is next, after a rival's play if there is one. */
function playing(hands, trick = null) {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  game.players.forEach((player, seat) => { player.hand = cards(hands[seat]); });
  return Object.assign(game, { turn: 0, opening: false, trick: trick && { player: 3, cards: cards(trick) } });
}
const MANY = '3S 4S 5D 6D 7S 8H 9D TC JD';
const others = (next = MANY) => [next, MANY, MANY];

test('goes out when it can', () => {
  assert.deepEqual(choosePlay(playing(['2C 2D', ...others()])), cards('2C 2D'));
  assert.deepEqual(choosePlay(playing(['2D', ...others()], 'AC')), ['2D']);
});

test('leads weak cards and keeps strong ones', () => {
  assert.equal(choosePlay(playing(['3H 9H 9C KC 2D', ...others()])).includes('2D'), false);
});

test('follows cheaply, without breaking up a pair', () => {
  assert.deepEqual(choosePlay(playing(['7C 7H 8C QC QH AD 2D', ...others()], '5C')), ['8C']);
});

test('passes when it cannot beat the last play', () => {
  const game = playing(['3H 4H 5H', ...others()], '2C');
  assert.equal(choosePlay(game), null);
  playTurn(game);
  assert.deepEqual(game.action, { player: 0, type: 'pass' });
});

test('avoids leading a low card to a rival with one card left', () => {
  const lead = choosePlay(playing(['4C 6C 6H 2D', ...others('KD')]));
  assert.notDeepEqual(lead, ['4C']);
});

test('chooses the same play whatever the rivals hold', () => {
  const mine = '4C 6C 6H 8C TS KD 2D';
  assert.deepEqual(choosePlay(playing([mine, '3S 4S', '5S 5D', '7S 7D'])), choosePlay(playing([mine, '2S 2H', 'AS AD', 'KS KH'])));
});

/** Plays the lowest cards it can, the most at once when leading. */
function simple(game) {
  const [choice] = options(game).sort((a, b) => b.length - a.length);
  if (choice) play(game, choice);
  else pass(game);
}

test('wins more than its share against players who always play low', () => {
  const rng = seededRng(3);
  const hands = 400;
  let wins = 0;
  for (let i = 0; i < hands; i++) {
    const game = createGame({ rng });
    deal(game);
    while (game.phase === 'play') (game.turn === i % 4 ? playTurn : simple)(game);
    if (game.result.winner === i % 4) wins++;
  }
  assert.ok(wins > hands * 0.3, `won ${wins} of ${hands}`);
});
