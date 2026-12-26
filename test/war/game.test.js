import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, isActive, play } from '../../war/src/game.js';
import { makeDeck, seededRng } from '../../deck.js';

const [YOU, COMPUTER] = [0, 1];

/** Starts a game with known decks, each listed from the top card down. */
function dealt(you, computer) {
  const game = createGame({ rng: seededRng(1) });
  [you, computer].forEach((cards, i) => { game.players[i].deck = cards.split(' ').reverse(); });
  return game;
}

const sizes = ({ players }) => players.map(({ deck }) => deck.length);
const table = ({ players }) => players.map((player) => player.table.map(({ card, up }) => (up ? card : `(${card})`)).join(' '));
const allCards = ({ players }) => players.flatMap(({ deck, table: cards }) => [...deck, ...cards.map(({ card }) => card)]).sort();

test('each player gets 26 different cards', () => {
  const game = createGame({ rng: seededRng(1) });
  assert.deepEqual(sizes(game), [26, 26]);
  assert.deepEqual(allCards(game), makeDeck().sort());
  assert.equal(game.phase, 'battle');
  assert.equal(isActive(game), false);
});

test('the higher card wins both, which go under the winner\'s deck', () => {
  const game = dealt('KS 2S 3S', '4H 5H 6H');
  play(game);
  assert.deepEqual(table(game), ['KS', '4H']);
  assert.deepEqual([game.winner, game.won, game.phase], [YOU, 2, 'battle']);
  assert.deepEqual(sizes(game), [4, 2]);
  const { deck } = game.players[YOU];
  assert.deepEqual(deck.slice(-2), ['3S', '2S']);
  assert.deepEqual(deck.slice(0, 2).sort(), ['4H', 'KS']);
  assert.equal(isActive(game), true);
});

test('each battle clears the last one from the table', () => {
  const game = dealt('KS 2S 3S', '4H 5H 6H');
  play(game);
  play(game);
  assert.deepEqual(table(game), ['2S', '5H']);
  assert.deepEqual([game.winner, game.won], [COMPUTER, 2]);
  assert.deepEqual(sizes(game), [3, 3]);
});

test('ranks run from two up to ace', () => {
  const ranks = [...'23456789TJQKA'];
  for (let i = 1; i < ranks.length; i++) {
    const game = dealt(`${ranks[i]}S 2C`, `${ranks[i - 1]}H 2D`);
    play(game);
    assert.equal(game.winner, YOU, `${ranks[i]} beats ${ranks[i - 1]}`);
  }
});

test('equal cards start a war, won with a card face down and another face up', () => {
  const game = dealt('7S 2S 9S 3S', '7H KH 8H 4H');
  play(game);
  assert.deepEqual([game.winner, game.phase], [null, 'war']);
  assert.deepEqual(sizes(game), [3, 3]);
  play(game);
  assert.deepEqual(table(game), ['7S (2S) 9S', '7H (KH) 8H']);
  assert.deepEqual([game.winner, game.won, game.phase], [YOU, 6, 'battle']);
  assert.deepEqual(sizes(game), [7, 1]);
});

test('another tie continues the war', () => {
  const game = dealt('7S 2S 9S 3S 4S 5S', '7H KH 9H 4H AH 6H');
  play(game);
  play(game);
  assert.deepEqual([game.winner, game.phase], [null, 'war']);
  play(game);
  assert.deepEqual(table(game), ['7S (2S) 9S (3S) 4S', '7H (KH) 9H (4H) AH']);
  assert.deepEqual([game.winner, game.won], [COMPUTER, 10]);
  assert.deepEqual(sizes(game), [1, 11]);
});

test('winning every card wins the game', () => {
  const game = dealt('KS 2S', '4H');
  play(game);
  assert.deepEqual([game.phase, game.winner, game.shortOfCards], ['gameOver', YOU, false]);
  assert.deepEqual(sizes(game), [3, 0]);
  assert.equal(isActive(game), false);
  assert.throws(() => play(game));
});

for (const left of ['', ' 5S']) test(`a player with ${left ? 'one card' : 'no cards'} left for a war loses`, () => {
  const game = dealt(`7S${left}`, '7H KH 8H');
  play(game);
  assert.deepEqual([game.phase, game.winner, game.shortOfCards], ['gameOver', COMPUTER, true]);
});

test('when neither can finish a war, the one with fewer cards loses', () => {
  const game = dealt('7S 5S', '7H');
  play(game);
  assert.deepEqual([game.phase, game.winner, game.shortOfCards], ['gameOver', YOU, true]);
});

test('when both run short of cards at once, the game is a draw', () => {
  const game = dealt('7S 5S', '7H 6H');
  play(game);
  assert.deepEqual([game.phase, game.winner, game.shortOfCards], ['gameOver', null, true]);
});

test('games end, without losing or repeating a card', () => {
  const deck = makeDeck().sort();
  for (let seed = 0; seed < 200; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    let turns = 0;
    while (game.phase !== 'gameOver') {
      play(game);
      assert.ok(++turns < 10000, `seed ${seed} ends`);
      if (game.phase === 'war') assert.deepEqual(allCards(game), deck);
      else if (!game.shortOfCards) assert.deepEqual(game.players.flatMap((player) => player.deck).sort(), deck);
    }
  }
});
