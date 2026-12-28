/** The gross price in cents. */
export function gross(cents, percent) {
  return Math.round(cents * (1 + percent / 100));
}
