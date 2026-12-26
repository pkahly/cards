import test from 'node:test';
import assert from 'node:assert/strict';
import { playStep } from '../../tongits/src/ai.js';
import { arrange, createGame, deal, discard, drawStock, fold, meld } from '../../tongits/src/game.js';
import { seededRng, shuffle } from '../../deck.js';

const cards = (text) => text.split(' ').filter(Boolean);
const JUNK = ['2C 4D 6S 8H TD QC', '2H 4C 6H 8S TC QD'];

/** Sets up the computer's turn. `melds` lists each player's melds. */
function facing({ hand, melds = [[], [], []], rivals = JUNK, discards = 'KC', stock = 'JS JH JC', phase = 'draw' }) {
  const game = createGame({ rng: seededRng(1) });
  Object.assign(game, { phase, turn: 0, hands: 1, pot: 30, stock: cards(stock), discards: cards(discards) });
  [hand, ...rivals].forEach((held, i) => Object.assign(game.players[i], {
    hand: cards(held), money: 90, melds: melds[i].map((text) => ({ cards: cards(text), hidden: false, added: [] })),
  }));
  return game;
}
function step(options) {
  const game = facing(options);
  playStep(game);
  return game;
}

test('takes a discard that makes its only meld, or else draws', () => {
  assert.equal(step({ hand: 'KS KH 2D 5C 9S', discards: 'KC' }).action.type, 'take');
  assert.equal(step({ hand: 'KS QH 2D 5C 9S', discards: 'KC' }).action.type, 'draw');
});

test('opens with one meld, laying a secret four face down', () => {
  const { players: [{ melds: [open] }] } = step({ hand: '5S 5H 5D 8C KD', phase: 'play' });
  assert.deepEqual(open.cards, cards('5S 5H 5D'));
  const { players: [{ melds: [secret] }] } = step({ hand: '5S 5H 5D 5C 8C 9C TC KD 2S', phase: 'play' });
  assert.equal(secret.hidden, true);
});

test('lays off loose cards on a rival\'s meld', () => {
  const { action } = step({ hand: '8H 2C KD', melds: [['9S 9C 9D'], ['5H 6H 7H'], []], phase: 'play' });
  assert.deepEqual([action.type, action.owner, action.cards], ['layOff', 1, ['8H']]);
});

test('goes out as soon as it can', () => {
  assert.equal(step({ hand: '5S 5H 5D 8C 9C TC', phase: 'play' }).result.type, 'tongit');
  assert.equal(step({ hand: '5S 5H 5D KD', melds: [['9S 9C 9D'], [], []], phase: 'play' }).result.type, 'tongit');
});

test('discards a high loose card rather than one that could make a meld', () => {
  const { action } = step({ hand: '5S 5H 6H 2C KD', melds: [['9S 9C 9D'], [], []], phase: 'play' });
  assert.deepEqual([action.type, action.card], ['discard', 'KD']);
});

test('calls Draw when nobody can challenge, or with a low hand', () => {
  const mine = [['9S 9C 9D'], [], []];
  assert.equal(step({ hand: 'KS QH', melds: mine }).result?.type, 'draw');
  const opened = [['9S 9C 9D'], ['5H 6H 7H'], ['TH JH QH']];
  assert.equal(step({ hand: 'AS', melds: opened }).action.type, 'callDraw');
  assert.equal(step({ hand: 'KS QH 8C 7D 6S', melds: opened }).action.type, 'draw');
});

test('challenges with a low hand and folds a high one', () => {
  const opened = [['9S 9C 9D'], ['5H 6H 7H'], ['TH JH QH']];
  const respond = (hand) => {
    const game = facing({ hand, melds: opened, phase: 'respond' });
    game.caller = 2;
    playStep(game);
    return game.action.type;
  };
  assert.equal(respond('AS'), 'challenge');
  assert.equal(respond('KS QS 8C 7D 6S'), 'fold');
});

/** A game in progress after `steps` steps of computer play, or null if a hand has ended. */
function inProgress(seed, steps) {
  const game = createGame({ rng: seededRng(seed) });
  deal(game);
  for (let i = 0; i < steps && !game.result; i++) playStep(game);
  return game.result ? null : game;
}

test('does not use the rivals\' cards or the stock', () => {
  let compared = 0;
  for (let seed = 0; seed < 60; seed++) {
    const [seen, changed] = [0, 1].map(() => inProgress(seed, seed % 25));
    if (!seen) continue;
    const rivals = changed.players.filter((_, seat) => seat !== changed.turn);
    const hidden = shuffle([...rivals.flatMap(({ hand }) => hand), ...changed.stock], seededRng(seed + 1000));
    for (const rival of rivals) rival.hand = hidden.splice(0, rival.hand.length);
    changed.stock = hidden;
    // What is drawn may differ, but not the choice to draw.
    playStep(seen);
    playStep(changed);
    assert.deepEqual(changed.action, seen.action);
    compared++;
  }
  assert.ok(compared > 20, `compared ${compared}`);
});

test('computers finish whole games, with no money appearing or vanishing', () => {
  for (let seed = 0; seed < 3; seed++) {
    const game = createGame({ rng: seededRng(seed) });
    while (game.phase !== 'gameOver') {
      if (game.phase === 'deal') {
        assert.ok(game.hands < 500, 'the game ends');
        deal(game);
      } else {
        playStep(game);
      }
      const { players, pot, stock, discards } = game;
      assert.equal(players.reduce((total, { money }) => total + money, pot), 300);
      const all = [...stock, ...discards, ...players.flatMap(({ hand, melds }) => [...hand, ...melds.flatMap((m) => m.cards)])];
      assert.equal(new Set(all).size, 52);
      assert.equal(all.length, 52);
    }
  }
});

/** Opens when possible, never calls or challenges, and discards its highest loose card. */
function simpleStep(game) {
  const player = game.players[game.turn];
  const { melds, loose } = arrange(player.hand);
  if (game.phase === 'respond') fold(game);
  else if (game.phase === 'draw') drawStock(game);
  else if (player.melds.length === 0 && melds.length > 0) meld(game, melds[0]);
  else discard(game, loose.toSorted((a, b) => arrange([b]).points - arrange([a]).points)[0] ?? player.hand[0]);
}

test('beats two simple rivals', () => {
  const HANDS = 300;
  const game = createGame({ rng: seededRng(3) });
  let [profit, wins] = [0, 0];
  for (let i = 0; i < HANDS; i++) {
    game.players.forEach((player) => { player.money = 1000; });
    Object.assign(game, { phase: 'deal', pot: 0, dealer: i % 3, lastWinner: null });
    deal(game);
    while (!game.result) (game.turn === 0 ? playStep : simpleStep)(game);
    profit += game.result.payments[0];
    if (game.result.winner === 0) wins++;
  }
  assert.ok(wins / HANDS > 0.45, `won ${wins} of ${HANDS}`);
  assert.ok(profit / HANDS > 5, `$${(profit / HANDS).toFixed(2)} a hand`);
});
