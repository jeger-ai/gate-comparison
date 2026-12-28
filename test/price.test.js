import { expect, test } from "vitest";
import { total } from "../src/price.js";

test("a small order has no discount", () => {
  expect(total(250, 2)).toBe(500);
  expect(total(250, 9)).toBe(2250);
});

test("ten or more get 10 % off", () => {
  expect(total(250, 10)).toBe(2250);
  expect(total(99, 11)).toBe(980);
});

test("a quantity below one is refused", () => {
  expect(() => total(250, 0)).toThrow(RangeError);
});

test("half a piece is refused", () => {
  expect(() => total(250, 1.5)).toThrow(RangeError);
});
