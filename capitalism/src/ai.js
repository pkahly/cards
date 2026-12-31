import { give, giveCount, isTrump, options, pass, play, rankOf, sortHand } from './game.js';

/** What each part of a hand and of a play is worth. Random changes to them did not win more in self-play. */
const WEIGHTS = { power: 2, set: 0.3, trump: 0.6, stuck: 2, card: 0.1, lead: 0.4, follow: 0.1, skip: 0.1, danger: 0.3 };
const ACE = 11;

/** Estimates the chance, from 0 to 1, that nobody beats a play. */
const strength = (cards) => (isTrump(cards[0]) ? 1
  : (rankOf(cards[0]) / ACE) ** WEIGHTS.power * (1 - WEIGHTS.set) + WEIGHTS.set * (cards.length - 1) / 3);

/** Estimates how hard it is to be rid of a hand: each set may lose the lead, and each 2 regains it but needs a set to lead next. */
function burden(hand) {
  const twos = hand.filter(isTrump).length;
  const sets = [...Map.groupBy(hand.filter((card) => !isTrump(card)), ([rank]) => rank).values()];
  return sets.reduce((total, set) => total + 1 - strength(set), 0)
    - WEIGHTS.trump * Math.min(twos, sets.length) + WEIGHTS.stuck * Math.max(0, twos - sets.length);
}

const without = (hand, cards) => hand.filter((card) => !cards.includes(card));

/** Returns the cards to play, or null to pass. Uses only the player's own cards and how many the rivals hold. */
export function choosePlay(game) {
  const { players, turn, trick } = game;
  const { hand } = players[turn];
  // A 2 that leaves only twos would make its player lead with one, and so be Scum 2.
  const choices = options(game).filter((cards) => cards.length === hand.length || !isTrump(cards[0]) || !without(hand, cards).every(isTrump));
  const last = choices.find(({ length }) => length === hand.length);
  if (last) return last;
  const sure = choices.find((cards) => {
    const rest = without(hand, cards);
    return isTrump(cards[0]) && !isTrump(rest[0]) && rest.every(([rank]) => rank === rest[0][0]);
  });
  if (sure) return sure;

  const before = burden(hand);
  const fewest = Math.min(...players.filter(({ place }, player) => player !== turn && place === null).map((rival) => rival.hand.length));
  /** @type {{ cards: string[] | null, gain: number }} */
  let best = { cards: null, gain: trick ? 0 : -Infinity };
  for (const cards of choices) {
    const chance = strength(cards);
    const urgency = fewest <= 2 ? WEIGHTS.danger : 0;
    const skips = trick && rankOf(cards[0]) === rankOf(trick.cards[0]);
    const gain = before - burden(without(hand, cards)) + WEIGHTS.card * cards.length + (WEIGHTS.lead + urgency) * chance
      + (trick ? WEIGHTS.follow : 0) + (skips ? WEIGHTS.skip : 0);
    if (gain > best.gain) best = { cards, gain };
  }
  return best.cards;
}

/** Chooses `count` cards to return in the exchange, leaving the hand that is easiest to be rid of. */
export function chooseGifts(hand, count) {
  const given = [];
  while (given.length < count) {
    const rest = sortHand(without(hand, given));
    const costs = rest.map((card) => burden(without(rest, [card])));
    given.push(rest[costs.indexOf(Math.min(...costs))]);
  }
  return given;
}

/** Plays, passes or returns cards for the player whose turn it is. */
export function playTurn(game) {
  if (game.phase === 'exchange') return give(game, chooseGifts(game.players[game.turn].hand, giveCount(game)));
  const cards = choosePlay(game);
  return cards ? play(game, cards) : pass(game);
}
