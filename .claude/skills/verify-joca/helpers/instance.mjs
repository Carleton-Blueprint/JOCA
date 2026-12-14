#!/usr/bin/env node
// Throwaway JOCA instance for verification: own Postgres cluster, own env, production build.
// Usage: node instance.mjs up [site|services] | doctor | down
// `up` is the public demo (DEMO_MODE=true). `up site` is the real site, with DEMO_MODE unset.
// `up services` is the real site with the Stripe test key and Resend key from joca-app's env files.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(SKILL, "../../..");
const APP = path.join(REPO, "joca-app");
const RUN = path.join(SKILL, ".run");
const STATE = path.join(RUN, "state.json");
const DATA = path.join(RUN, "pgdata");
const APP_PORT = Number(process.env.VERIFY_APP_PORT ?? 3100);
const DB_PORT = Number(process.env.VERIFY_DB_PORT ?? 55432);
const WIN = process.platform === "win32";

const say = (msg) => console.log(`[verify-joca] ${msg}`);
const readState = () =>
  fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : null;
const writeState = (state) => fs.writeFileSync(STATE, JSON.stringify(state, null, 2));

function pgBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  const found = spawnSync(WIN ? "where" : "which", ["pg_ctl"], { encoding: "utf8" });
  if (found.status === 0) return path.dirname(found.stdout.split(/\r?\n/)[0]);
  for (const root of ["C:/Program Files/PostgreSQL", "/usr/lib/postgresql"]) {
    if (!fs.existsSync(root)) continue;
    const newest = fs.readdirSync(root).sort((a, b) => Number(b) - Number(a))[0];
    if (newest) return path.join(root, newest, "bin");
  }
  throw new Error("No PostgreSQL binaries found. Install PostgreSQL or set PG_BIN to its bin folder.");
}
const pg = (tool) => path.join(pgBin(), WIN ? `${tool}.exe` : tool);

function run(label, cmd, args, opts = {}) {
  say(label);
  const logFile = path.join(RUN, "setup.log");
  const log = fs.openSync(logFile, "a");
  // File descriptors, not pipes: a Postgres child keeps pipes open on Windows and hangs the parent.
  const result = spawnSync(cmd, args, { stdio: ["ignore", log, log], cwd: APP, ...opts });
  fs.closeSync(log);
  if (result.status !== 0) {
    const tail = fs.readFileSync(logFile, "utf8").split("\n").slice(-25).join("\n");
    throw new Error(`${label} failed: ${result.error?.message ?? `exit ${result.status}`}\n${tail}`);
  }
}

const envFiles = () =>
  fs.readdirSync(APP).filter((f) => /^\.env(\.(local|production|development)(\.local)?)?$/.test(f));

/** The two keys `up services` borrows from the checkout. Nothing else is read out of its env files. */
function serviceKeys() {
  const { parse } = createRequire(path.join(APP, "package.json"))("dotenv");
  const local = Object.assign({}, ...envFiles().sort().map((f) => parse(fs.readFileSync(path.join(APP, f)))));
  const { STRIPE_SECRET_KEY, RESEND_API_KEY } = local;
  if (!STRIPE_SECRET_KEY?.startsWith("sk_test_")) throw new Error("`up services` needs a Stripe test key (sk_test_) in joca-app/.env.");
  if (!RESEND_API_KEY) throw new Error("`up services` needs RESEND_API_KEY in joca-app/.env.");
  return { STRIPE_SECRET_KEY, RESEND_API_KEY };
}

/** Every name the checkout's env files define is blanked, so no Neon, Resend or Stripe value leaks in. */
function appEnv(secret, mode, webhookSecret) {
  const env = { ...process.env };
  for (const file of envFiles()) {
    for (const line of fs.readFileSync(path.join(APP, file), "utf8").split(/\r?\n/)) {
      const key = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1];
      if (key) env[key] = "";
    }
  }
  delete env.NODE_ENV;
  const database = `postgresql://postgres@127.0.0.1:${DB_PORT}/joca_verify`;
  const base = `http://localhost:${APP_PORT}`;
  const real = mode === "services";
  const staff = real ? "delivered+staff@resend.dev" : "staff@example.com";
  Object.assign(env, {
    DATABASE_URL: database,
    DIRECT_URL: database,
    BETTER_AUTH_SECRET: secret,
    BETTER_AUTH_URL: base,
    NEXT_PUBLIC_BETTER_AUTH_URL: base,
    NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION: "false",
    DEMO_MODE: mode === "demo" ? "true" : "",
    // Staff for /admin/*. drive.mjs signs this address up itself.
    JOCA_ADMIN_EMAILS: staff,
    JOCA_APPROVALS_EMAIL: staff,
    // Dummies: the app requires them to be non-empty, and they can reach no real account.
    RESEND_API_KEY: "re_verify_dummy",
    STRIPE_SECRET_KEY: "sk_test_verify_dummy",
    STRIPE_WEBHOOK_SECRET: webhookSecret,
    JOCA_ETRANSFER_EMAIL: "etransfer@example.com",
    NEXT_TELEMETRY_DISABLED: "1",
  });
  return real ? Object.assign(env, serviceKeys()) : env;
}

function sourceFingerprint() {
  const git = (...args) => execFileSync("git", args, { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const changed = git("diff", "HEAD", "--", "joca-app");
  const added = git("ls-files", "--others", "--exclude-standard", "-z", "--", "joca-app").split("\0").filter(Boolean);
  const hash = createHash("sha1").update(git("rev-parse", "HEAD") + changed);
  for (const file of added) hash.update(file).update(fs.readFileSync(path.join(REPO, file)));
  return {
    commit: git("rev-parse", "--short", "HEAD").trim() + (changed || added.length ? "-dirty" : ""),
    hash: hash.digest("hex"),
  };
}

const portFree = (port) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });

function listenerPid(port) {
  if (WIN) {
    const out = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" }).stdout;
    const v6 = spawnSync("netstat", ["-ano", "-p", "TCPv6"], { encoding: "utf8" }).stdout;
    const line = `${out}\n${v6}`.split(/\r?\n/).find((l) => new RegExp(`:${port}\\s.*LISTENING`).test(l));
    return line ? Number(line.trim().split(/\s+/).pop()) : null;
  }
  const out = spawnSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).stdout;
  return out ? Number(out.split("\n")[0]) : null;
}

async function up() {
  const mode = process.argv[3] ?? "demo";
  if (!["demo", "site", "services"].includes(mode)) throw new Error("Use `up`, `up site` or `up services`.");
  if (mode === "services") serviceKeys(); // fail before anything starts
  if (fs.existsSync(RUN)) {
    throw new Error("A run already exists (.run/). Run `node instance.mjs doctor`, then `down`.");
  }
  for (const port of [APP_PORT, DB_PORT]) {
    if (!(await portFree(port))) throw new Error(`Port ${port} is taken. Set VERIFY_APP_PORT / VERIFY_DB_PORT.`);
  }
  fs.mkdirSync(RUN, { recursive: true });
  const state = { mode, appPort: APP_PORT, dbPort: DB_PORT, baseURL: `http://localhost:${APP_PORT}` };
  writeState(state);
  const nextEnv = path.join(APP, "next-env.d.ts");
  // Gitignored, so a fresh checkout has none until `next build` writes it.
  const nextEnvBefore = fs.existsSync(nextEnv) ? fs.readFileSync(nextEnv) : null;
  try {
    // Kept in state so a journey can sign the same verification link the app would email.
    state.authSecret = randomBytes(32).toString("hex");
    const env = appEnv(state.authSecret, mode, `whsec_${randomBytes(24).toString("hex")}`);
    state.databaseUrl = env.DATABASE_URL;
    state.webhookSecret = env.STRIPE_WEBHOOK_SECRET;
    run("initdb", pg("initdb"), ["-D", DATA, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"]);
    const options = `-p ${DB_PORT} -c listen_addresses=127.0.0.1` + (WIN ? "" : " -c unix_socket_directories=");
    run("start postgres", pg("pg_ctl"), ["-D", DATA, "-o", options, "-l", path.join(RUN, "pg.log"), "-w", "start"]);
    run("create database", pg("createdb"), ["-h", "127.0.0.1", "-p", String(DB_PORT), "-U", "postgres", "joca_verify"]);
    const node = (label, script, ...args) =>
      run(label, process.execPath, [path.join(APP, "node_modules", script), ...args], { env });
    node("prisma generate", "prisma/build/index.js", "generate");
    node("migrate", "prisma/build/index.js", "migrate", "deploy");
    node("seed", "tsx/dist/cli.mjs", "prisma/seed.ts");
    node("next build (about a minute)", "next/dist/bin/next", "build", "--turbopack");

    Object.assign(state, sourceFingerprint(), {
      buildId: fs.readFileSync(path.join(APP, ".next", "BUILD_ID"), "utf8"),
    });
    const log = fs.openSync(path.join(RUN, "server.log"), "a");
    const server = spawn(
      process.execPath,
      [path.join(APP, "node_modules/next/dist/bin/next"), "start", "-p", String(APP_PORT)],
      { cwd: APP, env, detached: true, stdio: ["ignore", log, log] },
    );
    server.unref();
    state.pid = server.pid;
    writeState(state);

    say("waiting for the app");
    const deadline = Date.now() + 90_000;
    for (;;) {
      try {
        const events = await fetch(`${state.baseURL}/events`).then((r) => r.text());
        if (events.includes("Summer Family Picnic")) break;
      } catch {}
      if (Date.now() > deadline) throw new Error("App never served seeded events. See .run/server.log.");
      await new Promise((r) => setTimeout(r, 1000));
    }
    say(`READY at ${state.baseURL} in ${mode} mode (commit ${state.commit}, pid ${state.pid})`);
  } catch (error) {
    const logs = ["setup.log", "pg.log", "server.log"]
      .map((name) => path.join(RUN, name))
      .filter((file) => fs.existsSync(file))
      .map((file) => `=== ${path.basename(file)}\n${fs.readFileSync(file, "utf8")}`);
    const failureLog = path.join(SKILL, "last-failed-setup.log");
    fs.writeFileSync(failureLog, logs.join("\n"));
    say(`full log: ${failureLog}`);
    await down();
    throw error;
  } finally {
    if (nextEnvBefore) fs.writeFileSync(nextEnv, nextEnvBefore);
  }
}

async function doctor() {
  const state = readState();
  if (!state?.pid) throw new Error("No running instance. Run `node instance.mjs up`.");
  let healthy = true;
  const check = (ok, label) => {
    healthy &&= ok;
    say(`${ok ? "ok  " : "FAIL"} ${label}`);
  };
  check(listenerPid(state.appPort) === state.pid, `port ${state.appPort} is served by our pid ${state.pid}`);
  check(/@127\.0\.0\.1:/.test(state.databaseUrl), "database is the local throwaway cluster");
  try {
    const { Client } = createRequire(path.join(APP, "package.json"))("pg");
    const db = new Client({ connectionString: state.databaseUrl });
    await db.connect();
    const { rows } = await db.query(
      "select (select count(*) from event)::int events, (select count(*) from election)::int elections",
    );
    await db.end();
    check(rows[0].events > 0 && rows[0].elections > 0, `seeded (${rows[0].events} events, ${rows[0].elections} elections)`);
  } catch (error) {
    check(false, `database reachable: ${error.message}`);
  }
  try {
    const res = await fetch(`${state.baseURL}/login`);
    const html = await res.text();
    const banner = html.includes("Not the official JOCA website");
    check(res.status === 200 && banner === (state.mode === "demo"), `/login answers in ${state.mode} mode`);
  } catch (error) {
    check(false, `app answers: ${error.message}`);
  }
  const buildId = fs.readFileSync(path.join(APP, ".next", "BUILD_ID"), "utf8");
  check(buildId === state.buildId, ".next is still the build this run made");
  check(sourceFingerprint().hash === state.hash, "source unchanged since the build");
  if (!healthy) {
    say("fix with `down` then `up`");
    process.exitCode = 1;
  }
}

async function down() {
  const state = readState();
  if (state?.pid && listenerPid(state.appPort) === state.pid) {
    if (WIN) spawnSync("taskkill", ["/PID", String(state.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-state.pid, "SIGTERM");
    say(`stopped app pid ${state.pid}`);
  }
  if (fs.existsSync(path.join(DATA, "postmaster.pid"))) {
    spawnSync(pg("pg_ctl"), ["-D", DATA, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
    say("stopped postgres");
  }
  // Windows can keep the folder locked for a while after Postgres has stopped.
  for (let attempt = 1; ; attempt++) {
    try {
      fs.rmSync(RUN, { recursive: true, force: true });
      break;
    } catch (error) {
      if (attempt === 30) throw error;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  say("removed .run/ (evidence/ is kept)");
}

const command = { up, doctor, down }[process.argv[2]];
if (!command) {
  console.error("usage: node instance.mjs up [site|services] | doctor | down");
  process.exit(2);
}
command().catch((error) => {
  console.error(`[verify-joca] ${error.message}`);
  process.exit(1);
});
