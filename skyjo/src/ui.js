import * as rules from './game.js';
import * as ai from './ai.js';
import { startDuel } from '../../duel.js';

/** The card's color, by the highest number that has it. */
const COLORS = [[-1, 'indigo'], [0, 'blue'], [4, 'green'], [8, 'yellow'], [12, 'red']];

/** Sets the attributes from which style.css draws the card. */
function paint(element, face) {
  const isNumber = face !== undefined && face !== 'back';
  element.toggleAttribute('data-back', face === 'back');
  element.toggleAttribute('data-number', isNumber);
  if (!isNumber) return;
  element.dataset.number = face.replace('-', '−');
  element.dataset.color = COLORS.find(([highest]) => rules.cardValue(face) <= highest)[1];
}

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
