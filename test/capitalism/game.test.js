import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TITLES, canGive, canPass, canPlay, createGame, deal, give, isActive, options, pass, play, playName, sortHand,
} from '../../capitalism/src/game.js';
import { makeDeck, seededRng } from '../../deck.js';

const cards = (text) => text.split(' ').filter(Boolean);
const places = (game) => game.players.map(({ place }) => place);
const handOf = (game, player) => game.players[player].hand;

/** A round in play with these hands, where player 0 leads and turns go in order. Players without cards are out already. */
function playing(hands) {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  let place = 0;
  game.players.forEach((player, id) => {
    player.hand = cards(hands[id]);
    if (player.hand.length === 0) player.place = place++;
  });
  return Object.assign(game, { turn: 0 });
}
const REST = ['3C 4C 9C', '3S 4S 9S', '3H 4H 9H', '3D 4D 9D', '5C 6C TC'];

/** Deals a second round after one that ended with these places. */
function secondRound(ranks, seed = 1) {
  const game = createGame({ rng: seededRng(seed) });
  Object.assign(game, { rounds: 1, players: ranks.map((rank) => ({ hand: [], rank, place: rank })) });
  deal(game);
  return game;
}

test('the titles go from President to Scum 2', () => {
  assert.deepEqual(TITLES, ['President', 'Vice President', 'Citizen 1', 'Citizen 2', 'Scum 1', 'Scum 2']);
});

test('the first round deals every card to six players without titles, and any of them can lead', () => {
  const leaders = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    deal(game);
    assert.equal(game.phase, 'play');
    assert.deepEqual(game.players.flatMap(({ hand }) => hand).sort(), makeDeck().sort());
    assert.deepEqual(game.players.map(({ hand }) => hand.length).sort(), [8, 8, 9, 9, 9, 9]);
    assert.equal(handOf(game, game.turn).length, 9);
    assert.ok(game.players.every(({ rank }) => rank === null));
    leaders.add(game.turn);
  }
  assert.equal(leaders.size, 6);
});

test('hands are sorted from threes to twos', () => {
  assert.deepEqual(sortHand(cards('2C AS 3H TD KC')), cards('3H TD KC AS 2C'));
});

test('any set of one rank can lead, but not mixed ranks or other players\' cards', () => {
  const game = playing(['5C 5S 5H 5D 8C', ...REST]);
  for (const set of ['5C', '5C 5S', '5C 5S 5H', '5C 5S 5H 5D', '8C']) assert.equal(canPlay(game, cards(set)), true, set);
  for (const set of ['', '5C 8C', '3C', '5C 5C']) assert.equal(canPlay(game, cards(set)), false, set);
  assert.equal(canPass(game), false);
  assert.throws(() => pass(game));
});

test('a play needs as many cards of an equal or higher rank', () => {
  const game = playing(['7C 7S QC', '6C 6S 7H 7D 8C 8S 8H KC', ...REST.slice(1)]);
  play(game, cards('7C 7S'));
  for (const set of ['7H 7D', '8C 8S']) assert.equal(canPlay(game, cards(set)), true, set);
  for (const set of ['6C 6S', '8C', 'KC', '8C 8S 8H']) assert.equal(canPlay(game, cards(set)), false, set);
  assert.throws(() => play(game, cards('KC')));
});

test('options lists each legal choice once per rank and size', () => {
  const game = playing(['7C 7S', '6C 7H 7D 8C 8S 8H 2C 2D', ...REST.slice(1)]);
  play(game, ['7C']);
  assert.deepEqual(options(game), [['7H'], ['8C'], ['2C']]);
  assert.deepEqual(options(playing(['3C 3S 2C', ...REST])), [['3C'], cards('3C 3S')]);
});

test('passing moves on, and a player who passed can play later in the trick', () => {
  const game = playing(['5S 7S', '3C 9C', '6S 9S', ...REST.slice(2)]);
  play(game, ['5S']);
  pass(game);
  assert.equal(game.players[1].mark, 'pass');
  play(game, ['6S']);
  for (let i = 0; i < 4; i++) pass(game);
  assert.equal(game.turn, 1);
  assert.equal(canPlay(game, ['9C']), true);
});

test('when everyone else passes, the last to play leads', () => {
  const game = playing(['5S 7S', ...REST]);
  play(game, ['5S']);
  for (let i = 0; i < 5; i++) pass(game);
  assert.equal(game.turn, 0);
  assert.equal(game.trick, null);
  assert.ok(game.players.every(({ mark }) => mark === null));
});

test('an equal rank skips the next player', () => {
  const game = playing(['4H 7S', '4C 9C', ...REST.slice(1)]);
  play(game, ['4H']);
  assert.equal(game.action.skipped, null);
  play(game, ['4C']);
  assert.equal(game.action.skipped, 2);
  assert.equal(game.players[2].mark, 'skip');
  assert.equal(game.turn, 3);
});

test('a skip passes over players who are out', () => {
  const game = playing(['4H 7S', '4C 9C', '', '3S 9S', '3H 9H', '3D 9D']);
  play(game, ['4H']);
  play(game, ['4C']);
  assert.equal(game.action.skipped, 3);
  assert.equal(game.turn, 4);
});

test('skipping the only other player wins the pile', () => {
  const game = playing(['4H 7S', '4C 9C', '', '', '', '']);
  play(game, ['4H']);
  play(game, ['4C']);
  assert.equal(game.action.skipped, 0);
  assert.equal(game.turn, 1);
  assert.equal(game.trick, null);
});

test('one 2 beats a set of any size, clears the pile, and its player leads', () => {
  const game = playing(['AC AS AH 5C', '2C 2S 6C', ...REST.slice(1)]);
  play(game, cards('AC AS AH'));
  assert.equal(canPlay(game, cards('2C 2S')), false, 'twos are played one at a time');
  play(game, ['2C']);
  assert.equal(game.trick, null);
  assert.equal(game.action.clears, true);
  assert.equal(game.turn, 1);
  assert.equal(canPlay(game, ['2S']), false, 'a 2 cannot lead');
  assert.equal(canPlay(game, ['6C']), true);
});

test('playing a 2 as the last card on a pile goes out, and the next player leads', () => {
  const game = playing(['5S 7S', '2C', ...REST.slice(1)]);
  play(game, ['5S']);
  play(game, ['2C']);
  assert.equal(game.players[1].place, 0);
  assert.equal(game.turn, 2);
  assert.equal(game.trick, null);
});

test('a player who must lead with only twos becomes Scum 2', () => {
  const game = playing(['5S 7S', '2C 2S', ...REST.slice(1)]);
  play(game, ['5S']);
  play(game, ['2C']);
  assert.equal(game.players[1].place, 5);
  assert.deepEqual(handOf(game, 1), []);
  assert.deepEqual(game.action.finished, [{ player: 1, place: 5, stuck: true }]);
  assert.equal(game.turn, 2);
});

test('winning a pile by passes with only twos left also makes Scum 2', () => {
  const game = playing(['5S 2C', ...REST]);
  play(game, ['5S']);
  for (let i = 0; i < 5; i++) pass(game);
  assert.equal(game.players[0].place, 5);
  assert.equal(game.turn, 1);
});

test('taking the lead from a player who is out with only twos also makes Scum 2, and the next stuck player is Scum 1', () => {
  const game = playing(['5S', '2C', '2S 2H', ...REST.slice(2)]);
  play(game, ['5S']);
  for (let i = 0; i < 5; i++) pass(game);
  assert.deepEqual(places(game), [0, 5, 4, null, null, null]);
  assert.equal(game.turn, 3);
});

test('when a player who is out wins the pile, the next player leads', () => {
  const game = playing(['5S', ...REST]);
  play(game, ['5S']);
  assert.deepEqual(game.action.finished, [{ player: 0, place: 0, stuck: false }]);
  for (let i = 0; i < 5; i++) pass(game);
  assert.equal(game.turn, 1);
  assert.equal(game.trick, null);
});

test('the round ends when one player is left, who takes the last free title', () => {
  const game = playing(['5S', '7S 8S', '', '', '', '']);
  play(game, ['5S']);
  assert.equal(game.phase, 'deal');
  assert.deepEqual(places(game), [4, 5, 0, 1, 2, 3]);
  assert.deepEqual(game.players.map(({ rank }) => rank), places(game));

  const stuck = playing(['5S 2C', '7S 8S', '', '', '', '']);
  play(stuck, ['5S']);
  pass(stuck);
  assert.deepEqual(places(stuck), [5, 4, 0, 1, 2, 3]);
});

test('later rounds seat players by title, and the scums give up their best cards', () => {
  const ranks = [3, 5, 0, 4, 1, 2];
  for (let seed = 1; seed <= 20; seed++) {
    const game = secondRound(ranks, seed);
    assert.deepEqual(game.seats, [2, 4, 5, 0, 3, 1]);
    assert.equal(game.phase, 'exchange');
    assert.equal(game.turn, 2);
    assert.deepEqual(game.gifts.map(({ from, to, cards: given }) => [from, to, given.length]), [[1, 2, 2], [3, 4, 1]]);
    const value = (card) => '3456789TJQKA2'.indexOf(card[0]);
    for (const { from, to, cards: given } of game.gifts) {
      assert.ok(given.every((card) => handOf(game, to).includes(card)));
      assert.ok(Math.min(...given.map(value)) >= Math.max(...handOf(game, from).map(value)));
    }
    assert.deepEqual(game.players.flatMap(({ hand }) => hand).sort(), makeDeck().sort());
  }
});

test('the President returns any two cards, then the Vice President one, and the President leads', () => {
  const game = secondRound([0, 1, 2, 3, 4, 5]);
  const [first, second, third] = handOf(game, 0);
  assert.equal(canGive(game, [first]), false);
  assert.equal(canGive(game, [first, second, third]), false);
  assert.equal(canGive(game, [first, first]), false);
  assert.equal(canGive(game, handOf(game, 1).slice(0, 2)), false);
  assert.throws(() => play(game, [first]));
  give(game, [first, second]);
  assert.ok([first, second].every((card) => handOf(game, 5).includes(card)));
  assert.equal(game.turn, 1);
  const [mine] = handOf(game, 1);
  give(game, [mine]);
  assert.ok(handOf(game, 4).includes(mine));
  assert.equal(game.phase, 'play');
  assert.equal(game.turn, 0);
  assert.deepEqual(game.players.map(({ hand }) => hand.length), [9, 9, 9, 9, 8, 8]);
  assert.equal(game.gifts.length, 4);
  assert.throws(() => give(game, [handOf(game, 0)[0]]));
});

test('turns follow the seats', () => {
  const game = secondRound([3, 5, 0, 4, 1, 2]);
  give(game, handOf(game, 2).slice(0, 2));
  give(game, handOf(game, 4).slice(0, 1));
  play(game, options(game)[0]);
  assert.equal(game.turn, 4);
});

test('plays have names', () => {
  assert.deepEqual(['TC', 'TC TS', 'QC QS QH', '4C 4S 4H 4D', '2C'].map((text) => playName(cards(text))),
    ['10', 'pair of 10s', 'three queens', 'four 4s', '2']);
});

test('leaving loses progress once a round was dealt', () => {
  const game = createGame();
  assert.equal(isActive(game), false);
  deal(game);
  assert.equal(isActive(game), true);
  assert.throws(() => deal(game));
});

test('random rounds always end with every title given once', () => {
  const rng = seededRng(9);
  const game = createGame({ rng });
  const pick = (list) => list[Math.floor(rng() * list.length)];
  for (let round = 0; round < 300; round++) {
    deal(game);
    while (game.phase === 'exchange') give(game, handOf(game, game.turn).slice(0, game.players[game.turn].rank === 0 ? 2 : 1));
    for (let moves = 0; game.phase === 'play'; moves++) {
      assert.ok(moves < 1000);
      const choices = options(game);
      assert.ok(canPass(game) || choices.length > 0);
      if (choices.length === 0 || (canPass(game) && rng() < 0.3)) pass(game);
      else play(game, pick(choices));
    }
    assert.deepEqual(places(game).sort(), [0, 1, 2, 3, 4, 5]);
  }
});
