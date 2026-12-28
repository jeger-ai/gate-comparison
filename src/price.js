/** Total in cents for `quantity` pieces; ten or more get 10 % off. */
export function total(cents, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) throw new RangeError("quantity must be a positive whole number");
  const sum = cents * quantity;
  return quantity >= 10 ? Math.round(sum * 0.9) : sum;
}
