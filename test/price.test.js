import { expect, test } from "vitest";
import { total } from "../src/price.js";

test("a small order has no discount", () => {
  expect(total(250, 2)).toBe(500);
  expect(total(250, 9)).toBe(2250);
});

test("a quantity below one is refused", () => {
  expect(() => total(250, 0)).toThrow(RangeError);
});
