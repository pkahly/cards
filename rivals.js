/** The computer's players in the games played for money against several of them. */
import { shuffle } from './deck.js';

/** The 20 most common first names in the Philippines, by the national ranks on forebears.io. */
const NAMES = [
  'Mary', 'Maria', 'John', 'Jose', 'Mark', 'Michael', 'Joel', 'Romeo', 'Antonio', 'Reynaldo',
  'Jocelyn', 'Rolando', 'Danilo', 'Joseph', 'Richard', 'Rogelio', 'Teresita', 'Eduardo', 'Roberto', 'Maricel',
];

/** Returns `count` different names at random. */
export const rivalNames = (count, rng) => shuffle([...NAMES], rng).slice(0, count);

const list = new Intl.ListFormat('en-GB');

/** Says who has run out of money and who has the most, given each player's name and money. */
export function gameOverText(names, money) {
  const having = (amount) => list.format(names.filter((_, seat) => money[seat] === amount));
  return `Out of money: ${having(0)}. Most money: ${having(Math.max(...money))}.`;
}
