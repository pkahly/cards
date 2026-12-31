import * as rules from './game.js';
import * as easy from './ai.js';
import * as hard from './expert.js';
import { startDuel } from '../../duel.js';
import { $ } from '../../page.js';

const LEVELS = { easy, hard };
const LEVEL_KEY = 'cards.difficulty.skyjo';

const level = () => LEVELS[$('difficulty').value];

/** Plays at the difficulty chosen at each move. */
const ai = {
  reveal: (game) => level().reveal(game),
  draw: (game) => level().draw(game),
  place: (game) => level().place(game),
};

function loadLevel() {
  try {
    const saved = localStorage.getItem(LEVEL_KEY);
    return saved !== null && Object.hasOwn(LEVELS, saved) ? saved : 'hard';
  } catch {
    return 'hard';
  }
}

function saveLevel() {
  try {
    localStorage.setItem(LEVEL_KEY, $('difficulty').value);
  } catch (error) {
    console.warn('Could not save the difficulty', error);
  }
}

/**
 * The card's color, by the highest number that has it.
 * @type {[number, string][]}
 */
const COLORS = [[-1, 'indigo'], [0, 'blue'], [4, 'green'], [8, 'yellow'], [12, 'red']];

/** Sets the attributes from which style.css draws the card. */
function paint(element, face) {
  const isNumber = face !== undefined && face !== 'back';
  element.toggleAttribute('data-back', face === 'back');
  element.toggleAttribute('data-number', isNumber);
  if (!isNumber) return;
  element.dataset.number = face.replace('-', '−');
  element.dataset.color = COLORS.find(([highest]) => rules.cardValue(face) <= highest)?.[1] ?? '';
}

$('difficulty').value = loadLevel();
$('difficulty').addEventListener('change', saveLevel);

startDuel({
  name: 'skyjo',
  rules,
  ai,
  cards: { cardName: rules.cardName, paint },
  roundLabel: ({ round }) => `Round ${round}`,
  roundNote: ({ closer, doubled }) => {
    if (!doubled) return '';
    return `${closer === 0 ? 'Your' : "Computer's"} score doubled.`;
  },
});
