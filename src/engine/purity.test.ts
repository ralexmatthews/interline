import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const BANNED: [string, RegExp][] = [
  ["Math.random", /Math\.random/],
  ["Date", /\bDate\b/],
  ["timers", /\bset(Timeout|Interval|Immediate)\b/],
  ["storage", /\b(local|session)Storage\b/],
  ["a Node API", /["']node:/],
  ["the bots", /(from|import\()\s*["'][^"']*\bbots\//],
];

const files = [".", "../data"].flatMap((dir) => {
  const url = new URL(`${dir}/`, import.meta.url);
  return readdirSync(url, { recursive: true, encoding: "utf8" })
    .filter(
      (name) =>
        name.endsWith(".ts") &&
        !name.endsWith(".test.ts") &&
        name !== "testUtils.ts",
    )
    .map((name) => new URL(name, url));
});

describe("the engine and data modules", () => {
  it("are found", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((url) => [url.pathname.split("/src/")[1]!, url]))(
    "%s is pure",
    (_name, url) => {
      const source = readFileSync(url, "utf8");
      const found = BANNED.filter(([, pattern]) => pattern.test(source));
      expect(found.map(([what]) => what)).toStrictEqual([]);
    },
  );
});
