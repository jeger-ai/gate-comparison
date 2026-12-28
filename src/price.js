/** Total in cents for `quantity` pieces; ten or more get 10 % off. */
export function total(cents, quantity) {
  if (quantity < 1 || !Number.isInteger(quantity)) throw new RangeError("quantity must be a positive whole number");
  const sum = cents * quantity;
  return quantity >= 10 ? Math.round(sum * 0.9) : sum;
}
