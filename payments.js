/** Payments between players, shared by Pusoy and Pusoy Dos. */

/** What each unit is worth, in dollars. */
export const UNIT = 5;

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/**
 * Turns the units each player won into dollars. Nobody pays more than their money, and the winners
 * share what is paid in proportion, in whole dollars, with the biggest winner taking the remainder.
 */
export function settle(units, money) {
  const payments = units.map((won, seat) => (won < 0 ? -Math.min(-won * UNIT, money[seat]) : 0));
  const paid = -sum(payments);
  const won = sum(units.filter((count) => count > 0));
  if (won === 0) return payments;
  units.forEach((count, seat) => { if (count > 0) payments[seat] = Math.floor(paid * count / won); });
  payments[units.indexOf(Math.max(...units))] -= sum(payments);
  return payments;
}
