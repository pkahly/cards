import * as rules from './game.js';
import * as ai from './ai.js';
import { startDuel } from '../../duel.js';
import { preloadCards } from '../../page.js';

preloadCards();
startDuel({ name: 'golf', rules, ai, roundLabel: ({ round, rounds }) => `Round ${round} of ${rounds}` });
