/** Worker that plays rounds of the hard player against the easy one, and posts its total lead in points. */
import { parentPort, workerData } from 'node:worker_threads';
import * as easy from '../../skyjo/src/ai.js';
import * as expert from '../../skyjo/src/expert.js';
import { createGame } from '../../skyjo/src/game.js';
import { seededRng } from '../../deck.js';

let lead = 0;
for (const seed of workerData) {
  for (const seat of [0, 1]) {
    const game = createGame({ rng: seededRng(seed) });
    while (game.history.length === 0) {
      if (game.turns > 500) throw new Error(`seed ${seed} stalled`);
      if (game.phase === 'draw' && game.turn === seat) {
        expert.draw(game);
        expert.place(game);
      } else {
        easy.playTurn(game);
      }
    }
    lead += game.totals[1 - seat] - game.totals[seat];
  }
}
parentPort.postMessage(lead);
