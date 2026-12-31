import { cardValue, options, pass, play, playValues, playsIn } from './game.js';

/** Strengths of five-card plays, from straight to straight flush, by their level in `playValues`. */
const FIVE_STRENGTH = { 4: 0.15, 5: 0.35, 6: 0.65, 7: 0.97, 8: 1 };
/** What each card played, taking the lead, playing instead of passing, and stopping a rival are worth. Tuned by self-play. */
const WEIGHTS = { card: 0.3, lead: 0.5, follow: 0.2, danger: 1 };

/** Estimates the chance, from 0 to 1, that nobody beats a play. Fitted to self-play. */
function strength(cards) {
  const [value] = /** @type {number[]} */ (playValues(cards));
  if (cards.length === 5) return FIVE_STRENGTH[value];
  if (cards.length === 3) return 0.7 + value / 40;
  if (cards.length === 2) return (value / 12) ** 2.5;
  return (cardValue(cards[0]) / 51) ** 8;
}

/** Returns a function that estimates how many times a player must lose the lead to be rid of some of a hand's cards. */
function burden(hand) {
  const maskOf = (cards) => cards.reduce((mask, card) => mask | (1 << hand.indexOf(card)), 0);
  const weigh = (cards) => ({ mask: maskOf(cards), weight: 1 - strength(cards) });
  const sets = new Map(playsIn(hand, [1, 2, 3]).map(weigh).map(({ mask, weight }) => [mask, weight]));
  const fives = playsIn(hand, [5]).map(weigh);
  const ranks = [...Map.groupBy(hand, ([rank]) => rank).values()].map(maskOf);

  /** The least burden of cards of one rank. */
  const splitSet = memoize((mask) => {
    if (mask === 0) return 0;
    let least = Infinity;
    for (const [set, weight] of sets) if ((set & mask) === set) least = Math.min(least, weight + splitSet(mask ^ set));
    return least;
  });
  const split = memoize((mask) => {
    let least = ranks.reduce((total, rank) => total + splitSet(mask & rank), 0);
    for (const five of fives) if ((five.mask & mask) === five.mask) least = Math.min(least, five.weight + split(mask ^ five.mask));
    return least;
  });
  return (cards) => split(maskOf(cards));
}

function memoize(compute) {
  const known = new Map();
  return (key) => {
    if (!known.has(key)) known.set(key, compute(key));
    return known.get(key);
  };
}

/** Returns the cards to play, or null to pass. Uses only the player's own cards and how many the rivals hold. */
export function choosePlay(game) {
  const { players, turn, trick } = game;
  const { hand } = players[turn];
  const choices = options(game);
  const last = choices.find(({ length }) => length === hand.length);
  if (last) return last;

  const burdenOf = burden(hand);
  const before = burdenOf(hand);
  const fewest = Math.min(...players.filter((_, seat) => seat !== turn).map((rival) => rival.hand.length));
  let best = { cards: null, gain: trick ? 0 : -Infinity };
  for (const cards of choices) {
    const chance = strength(cards);
    // A rival about to go out makes keeping the lead worth more than saving cards.
    const urgency = fewest <= cards.length ? WEIGHTS.danger : 0;
    const gain = before - burdenOf(hand.filter((card) => !cards.includes(card)))
      + WEIGHTS.card * cards.length + WEIGHTS.lead * chance + (trick ? WEIGHTS.follow : 0) + urgency * (trick ? chance : chance - 1);
    if (gain > best.gain) best = { cards, gain };
  }
  return best.cards;
}

/** Plays or passes for the player whose turn it is. */
export function playTurn(game) {
  const cards = choosePlay(game);
  if (cards) play(game, cards);
  else pass(game);
}
