import { expect, test } from "vitest";
import { money } from "../src/format.js";

test("money has two decimals", () => {
  expect(money(500)).toBe("5.00 EUR");
});

test("money groups thousands", () => {
  expect(money(123456)).toBe("1,234.56 EUR");
});
