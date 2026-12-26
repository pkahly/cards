import * as rules from './game.js';
import { $, rng, showCard } from '../../page.js';
import { act, show, startTable } from '../../table.js';

function renderStock(game) {
  const { stock, waste } = game.piles;
  showCard($('stock'), { card: stock.length > 0 ? 'back' : undefined, up: false, label: 'Draw pile', enabled: rules.canDraw(game) });
  $('stock').setAttribute('aria-label', `Draw pile: ${stock.length > 0
    ? `${stock.length} ${stock.length === 1 ? 'card' : 'cards'}`
    : waste.length > 0 ? 'empty, turn over the waste' : 'empty'}`);
}

const newGame = (drawCount) => show(rules.createGame({ drawCount, rng }));

startTable({
  rules,
  side: [{ parent: 'draw', name: 'waste', label: 'Waste' }],
  fan: (pile, { drawCount }) => (pile === 'waste' ? drawCount : 1),
  onRender: renderStock,
  onNewGame: () => $('new').showModal(),
});
$('stock').addEventListener('click', () => act(rules.draw));
$('new').addEventListener('submit', (event) => {
  const drawCount = Number(event.submitter.value);
  if (drawCount) newGame(drawCount);
});
newGame(1);
