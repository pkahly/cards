import * as rules from './game.js';
import { $, rng } from '../../page.js';
import { show, startTable } from '../../table.js';

const newGame = () => show(rules.createGame({ rng }));

startTable({
  rules,
  side: rules.CELLS.map((name, i) => ({ parent: 'cells', name, label: `Free cell ${i + 1}` })),
  onNewGame: (game) => {
    if (rules.isActive(game)) $('new').showModal();
    else newGame();
  },
});
$('new').addEventListener('submit', (event) => {
  if (event.submitter.value === 'new') newGame();
});
newGame();
