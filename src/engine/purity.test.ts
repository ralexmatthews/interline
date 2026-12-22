import { readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { describe, expect, it } from "vitest";

const BANNED: [string, RegExp][] = [
  ["Math.random", /Math\.random/],
  ["Date", /\bDate\b/],
  ["timers", /\bset(Timeout|Interval|Immediate)\b/],
  ["storage", /\b(local|session)Storage\b/],
  ["a Node API", /["']node:/],
  [
    "a bare Node module",
    new RegExp(
      `(\\bfrom|\\bimport|\\brequire)\\s*\\(?\\s*["'](${builtinModules.join("|")})(/[^"']*)?["']`,
    ),
  ],
  ["process", /\bprocess\b/],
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

const violations = (source: string) =>
  BANNED.filter(([, pattern]) => pattern.test(source)).map(([what]) => what);

describe("the engine and data modules", () => {
  it.each([
    'import { readFileSync } from "fs";',
    "import 'path';",
    'await import("fs/promises");',
    'require("os");',
  ])("would refuse %s", (source) => {
    expect(violations(source)).toStrictEqual(["a bare Node module"]);
  });

  it("would refuse process", () => {
    expect(violations("process.env.SEED")).toStrictEqual(["process"]);
  });

  it("are found", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((url) => [url.pathname.split("/src/")[1]!, url]))(
    "%s is pure",
    (_name, url) => {
      const source = readFileSync(url, "utf8");
      expect(violations(source)).toStrictEqual([]);
    },
  );
});
