import { expect, test } from "vitest";
import { oldLabel } from "../src/legacy.js";

test("the old label is in capitals", () => {
  expect(oldLabel("tea")).toBe("* TEA *");
});
