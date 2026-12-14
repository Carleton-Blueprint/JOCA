// Reseeding the throwaway database must not destroy ballots.
// Needs `instance.mjs up`. From the repo root:
//   bun test ./.claude/skills/verify-joca/helpers/seed.test.ts
import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const SKILL = path.resolve(import.meta.dir, "..");
const APP = path.resolve(SKILL, "../../../joca-app");
const state = JSON.parse(fs.readFileSync(path.join(SKILL, ".run/state.json"), "utf8"));
if (!/@127\.0\.0\.1:/.test(state.databaseUrl)) throw new Error("local throwaway database only");

const { Client } = createRequire(path.join(APP, "package.json"))("pg");
const db = new Client({ connectionString: state.databaseUrl });
await db.connect();
const rows = async (query: string) => (await db.query(query)).rows;

const ELECTION = "sample-election-bylaw-referendum";
afterAll(async () => {
  await db.query(`delete from candidate where id like 'seed-test-%'`);
  await db.query(`delete from "user" where id = 'seed-test-voter'`);
  await db.end();
});

test("a candidate removed from the seed keeps their votes; one without votes is dropped", async () => {
  // Two candidates that seed.ts does not list, as if they had just been removed from it.
  await db.query(`insert into candidate (id, "electionId", name, position) values
    ('seed-test-voted', '${ELECTION}', 'Withdrawn With Votes', 8),
    ('seed-test-unvoted', '${ELECTION}', 'Withdrawn Without Votes', 9)`);
  await db.query(`insert into "user" (id, "firstName", "lastName", name, email, "phoneNumber", "updatedAt")
    values ('seed-test-voter', 'Sam', 'Voter', 'Sam Voter', 'seed-test@example.com', '613-555-0100', now())`);
  await db.query(`insert into vote (id, "userId", "electionId", "candidateId")
    values ('seed-test-vote', 'seed-test-voter', '${ELECTION}', 'seed-test-voted')`);

  const seed = spawnSync("node", [path.join(APP, "node_modules/tsx/dist/cli.mjs"), "prisma/seed.ts"], {
    cwd: APP,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: state.databaseUrl, DIRECT_URL: state.databaseUrl },
  });
  expect(seed.status).toBe(0);

  expect(await rows(`select id from vote where id = 'seed-test-vote'`)).toEqual([{ id: "seed-test-vote" }]);
  expect(await rows(`select id from candidate where id like 'seed-test-%'`)).toEqual([{ id: "seed-test-voted" }]);
  expect(seed.stderr).toContain("Withdrawn With Votes");
}, 60_000);
