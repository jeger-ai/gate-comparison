import { expect, test } from "vitest";
import { total } from "../src/price.js";

test("a quantity below one is refused", () => {
  expect(() => total(250, 0)).toThrow(RangeError);
});
