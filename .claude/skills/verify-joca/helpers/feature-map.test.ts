// The feature map matches the journeys in drive.mjs. Needs no instance. From the repo root:
//   bun test ./.claude/skills/verify-joca/helpers/feature-map.test.ts
import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const SKILL = path.resolve(import.meta.dir, "..");
const read = (file: string) => fs.readFileSync(path.join(SKILL, file), "utf8");

const table = read("helpers/drive.mjs").match(/^const MODES = \{\n([\s\S]*?)\n\};/m)![1];
const journeys = [...table.matchAll(/^ {2}"?([\w-]+)"?:/gm)].map((m) => m[1]);

const features = fs.readdirSync(path.join(SKILL, "features")).filter((f) => f !== "README.md");
const commands = features.flatMap((f) => [...read(`features/${f}`).matchAll(/`drive\.mjs ([\w-]+)`/g)].map((m) => m[1]));

test("every journey has a command in a feature file", () => {
  expect(journeys.filter((name) => !commands.includes(name))).toEqual([]);
});

test("every command in a feature file names a journey", () => {
  expect(commands.filter((name) => !journeys.includes(name))).toEqual([]);
});

test("the index lists every feature file and no other", () => {
  const listed = [...read("features/README.md").matchAll(/^- \[[\w-]+\]\(([\w-]+\.md)\)/gm)].map((m) => m[1]);
  expect(listed.sort()).toEqual(features.sort());
});

test.each(features)("%s has the four sections in order", (file) => {
  expect([...read(`features/${file}`).matchAll(/^## (.+)$/gm)].map((m) => m[1])).toEqual([
    "Sub-features",
    "How to get to it (user POV)",
    "Driving it with Playwright (drive.mjs)",
    "Gotchas",
  ]);
});
