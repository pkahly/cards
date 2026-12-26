/** Helpers for testing the rules of games made of piles. */
const cards = (text, up) => text.split(' ').filter(Boolean).map((card) => ({ card, up }));

/** Replaces a game's cards, face up outside the stock; piles not given are empty. */
export function setPiles(game, piles) {
  for (const pile of Object.keys(game.piles)) game.piles[pile] = cards(piles[pile] ?? '', pile !== 'stock');
  return game;
}

export const names = (game, pile) => game.piles[pile].map(({ card }) => card).join(' ');
export const allCards = (game) => Object.values(game.piles).flat().map(({ card }) => card).sort();
export const suitRun = (suit, length = 13) => [...'A23456789TJQK'].slice(0, length).map((rank) => rank + suit).join(' ');
