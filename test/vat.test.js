import { expect, test } from "vitest";
import { gross } from "../src/vat.js";

test("the gross price is rounded to a cent", () => {
  expect(gross(1000, 19)).toBe(1190);
  expect(gross(99, 7)).toBe(106);
});
