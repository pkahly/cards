/** Finished games, stored in this browser separately for each card game. */
const storageKey = (game) => `cards.history.${game}`;

/** Returns every finished game, oldest first, as `{ date, scores }`. */
export function loadHistory(game) {
  try {
    const games = JSON.parse(localStorage.getItem(storageKey(game)) ?? 'null');
    return Array.isArray(games) ? games : [];
  } catch {
    return [];
  }
}

export function recordGame(game, scores, date = new Date()) {
  const games = [...loadHistory(game), { date: date.toISOString(), scores }];
  try {
    localStorage.setItem(storageKey(game), JSON.stringify(games));
  } catch (error) {
    console.warn('Could not save the game to history', error);
  }
}
