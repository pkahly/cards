import { makeDeck } from '../../deck.js';
import {
  arrange, callDraw, canCallDraw, canLayOff, canTongit, cardValue, challenge, discard, drawStock, fold, isMeld, layOff, meld, takeDiscard, takeOptions, tongit,
} from './game.js';

/** How many points a rival who has opened is expected to hold for each card in hand. */
const POINTS_PER_CARD = 3;
/** How far below a rival's expected points to be before calling Draw. */
const CALL_MARGIN = 0.6;
const CHALLENGE_MARGIN = 0.8;
/** The cost in points of each way the next player could meld a discard. */
const DANGER = 0.3;

const without = (cards, card) => cards.filter((other) => other !== card);
const pointsOf = (cards) => arrange(cards).points;
const expectedPoints = ({ hand }) => POINTS_PER_CARD * hand.length;
const openedRivals = ({ players, turn }) => players.filter(({ melds }, seat) => seat !== turn && melds.length > 0);

/** Lists the cards that could be in the stock or a rival's hand. */
function unseenCards({ players, discards, turn }) {
  const seen = new Set([...discards, ...players[turn].hand, ...players.flatMap(({ melds }) => melds.flatMap(({ cards }) => cards))]);
  return makeDeck().filter((card) => !seen.has(card));
}

/** Averages the points left after drawing one of `unseen` and discarding the worst card. */
function pointsAfterDraw(hand, unseen) {
  const now = pointsOf(hand);
  let total = 0;
  for (const card of unseen) {
    const { points, loose } = arrange([...hand, card]);
    total += Math.min(now, points - Math.max(0, ...loose.map(cardValue)));
  }
  return total / unseen.length;
}

/** Counts the pairs of unseen cards that would make a meld with `card`. */
function meldingPairs(card, unseen) {
  return unseen.flatMap((a, i) => unseen.slice(i + 1).filter((b) => isMeld([card, a, b]))).length;
}

export function chooseDiscard(game) {
  const { hand } = game.players[game.turn];
  const { loose } = arrange(hand);
  const unseen = unseenCards(game);
  const cost = (card) => {
    const rest = without(hand, card);
    return pointsOf(rest) + pointsAfterDraw(rest, unseen) + DANGER * meldingPairs(card, unseen);
  };
  const options = (loose.length > 0 ? loose : hand).map((card) => ({ card, cost: cost(card) }));
  return options.reduce((best, option) => (option.cost < best.cost ? option : best)).card;
}

/** Returns the cards to meld with the discard, or null to draw from the stock. */
function chooseTake(game) {
  const { hand, melds } = game.players[game.turn];
  const options = takeOptions(game).map((cards) => ({ cards, points: pointsOf(hand.filter((card) => !cards.includes(card))) }));
  if (options.length === 0) return null;
  const best = options.reduce((a, b) => (b.points < a.points ? b : a));
  const mustOpen = melds.length === 0 && arrange(hand).melds.length === 0;
  return mustOpen || best.points < pointsOf(hand) ? best.cards : null;
}

/** Prefers a secret four, then a set, which only one card can be laid off on. */
function chooseOpening({ hand }) {
  const priority = (cards) => (cards[0][0] !== cards[1][0] ? 0 : cards.length === 4 ? 2 : 1);
  return arrange(hand).melds.toSorted((a, b) => priority(b) - priority(a))[0];
}

/** Finds a loose card to lay off, on a rival's meld if possible. */
function chooseLayOff(game) {
  const { players, turn } = game;
  const { loose } = arrange(players[turn].hand);
  const targets = [...players.filter((_, seat) => seat !== turn), players[turn]].flatMap(({ melds }) => melds);
  return targets.flatMap((target) => loose.filter((card) => canLayOff(game, [card], target)).map((card) => ({ card, target })))[0];
}

function respond(game) {
  const { players, turn, caller } = game;
  const points = pointsOf(players[turn].hand);
  return points <= CHALLENGE_MARGIN * expectedPoints(players[caller]) ? challenge(game) : fold(game);
}

function startTurn(game) {
  const points = pointsOf(game.players[game.turn].hand);
  if (canCallDraw(game) && openedRivals(game).every((rival) => points <= CALL_MARGIN * expectedPoints(rival))) return callDraw(game);
  const cards = chooseTake(game);
  return cards ? takeDiscard(game, cards) : drawStock(game);
}

function finishTurn(game) {
  const player = game.players[game.turn];
  if (canTongit(game)) return tongit(game);
  const opening = player.melds.length === 0 && chooseOpening(player);
  if (opening) return meld(game, opening);
  const extra = chooseLayOff(game);
  if (extra) return layOff(game, [extra.card], extra.target);
  return discard(game, chooseDiscard(game));
}

/** Takes one action for the player whose turn it is. */
export function playStep(game) {
  if (game.phase === 'respond') respond(game);
  else if (game.phase === 'draw') startTurn(game);
  else finishTurn(game);
}
