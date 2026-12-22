import { expect, it } from "vitest";
import { doubleTapFilter } from "./doubleTap.ts";

it("ignores a second tap that lands where a button just was", () => {
  const ignore = doubleTapFilter();
  expect(ignore(1000, true)).toBe(false);
  expect(ignore(1200, false)).toBe(true);
  expect(ignore(1400, true)).toBe(true);
  expect(ignore(1800, true)).toBe(false);
});

it("lets quick taps on the map through", () => {
  const ignore = doubleTapFilter();
  expect(ignore(1000, false)).toBe(false);
  expect(ignore(1100, false)).toBe(false);
});
