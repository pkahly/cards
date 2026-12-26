import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseHands, playHands } from '../../pusoy/src/ai.js';
import { LOTS, compareLots, createGame, deal, isInOrder, sortHand } from '../../pusoy/src/game.js';
import { classify, compareHands } from '../../hands.js';
import { makeDeck, seededRng, shuffle } from '../../deck.js';

const cards = (text) => text.split(' ');
const randomHand = (rng) => shuffle(makeDeck(), rng).slice(0, 13);

test('arranges every card in order', () => {
  const rng = seededRng(1);
  for (let i = 0; i < 50; i++) {
    const hand = randomHand(rng);
    const hands = chooseHands(hand);
    assert.deepEqual(LOTS.map((lot) => hands[lot].length), [3, 5, 5]);
    assert.deepEqual(LOTS.flatMap((lot) => hands[lot]).sort(), hand.toSorted());
    assert.ok(isInOrder(hands));
  }
});

test('finds strong hands for the back', () => {
  const hands = chooseHands(cards('AS KS 9S 7S 5S QH QD JC JD 8H 6C 3H 2D'));
  assert.equal(classify(hands.back).type, 'flush');
  assert.equal(classify(hands.middle).type, 'pair');
  assert.equal(classify(hands.front).type, 'pair');
});

/** The best hand in the back, then the best of the rest in the middle. */
function greedy(hand) {
  const best = (from) => {
    let found = null;
    const pick = (chosen, start) => {
      if (chosen.length === 5) {
        if (!found || compareHands(chosen, found) > 0) found = chosen;
        return;
      }
      for (let i = start; i < from.length; i++) pick([...chosen, from[i]], i + 1);
    };
    pick([], 0);
    return found;
  };
  const back = best(hand);
  const rest = hand.filter((card) => !back.includes(card));
  const middle = best(rest);
  return { back, middle, front: sortHand(rest.filter((card) => !middle.includes(card))) };
}

test('beats a player who fills each hand greedily from the back', () => {
  const rng = seededRng(2);
  let units = 0;
  for (let i = 0; i < 600; i++) {
    const deck = shuffle(makeDeck(), rng);
    const lots = compareLots(chooseHands(deck.slice(0, 13)), greedy(deck.slice(13, 26)));
    for (const lot of LOTS) units += Math.sign(lots[lot]);
  }
  assert.ok(units > 60, `won ${units} units`);
});

test('declares a natural, and otherwise sets its hands', () => {
  const game = createGame({ rng: seededRng(1) });
  deal(game);
  game.players[1].cards = cards('AS AH KD KC 9S 9H 7D 7C 5S 5H 3D 3C 2S');
  playHands(game, 1);
  assert.equal(game.players[1].natural.type, 'sixPairs');
  playHands(game, 2);
  assert.equal(game.players[2].natural, null);
  assert.ok(isInOrder(game.players[2].hands));
});
