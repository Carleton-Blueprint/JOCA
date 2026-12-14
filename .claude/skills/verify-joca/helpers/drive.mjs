#!/usr/bin/env node
// Drives JOCA journeys in a real browser against the instance started by instance.mjs.
// Usage: node drive.mjs all | demo-login demo-lockdown events elections signup staff-admin applications membership
import fs from "node:fs";
import { createHmac } from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.resolve(SKILL, "../../../joca-app");
const stateFile = path.join(SKILL, ".run", "state.json");
if (!fs.existsSync(stateFile)) {
  console.error("No instance. Run `node instance.mjs up` first.");
  process.exit(2);
}
const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
if (!/@127\.0\.0\.1:/.test(state.databaseUrl) || !/^http:\/\/localhost:/.test(state.baseURL)) {
  console.error("Refusing to drive anything but the local throwaway instance.");
  process.exit(2);
}

const require = createRequire(path.join(APP, "package.json"));
const { chromium, expect } = require("@playwright/test");
const { Client } = require("pg");
const BASE = state.baseURL;

/* ---------- journeys ---------- */

const votable = (page) => page.getByRole("button", { name: "View details & Vote" });
const card = (page, testId, title) => page.getByTestId(testId).locator("> div").filter({ hasText: title });

async function demoLogin(t) {
  const { page } = t;
  await t.step("open /login", () => page.goto(`${BASE}/login`));
  await t.step("choose Try the demo", async () => {
    await page.getByRole("button", { name: "Try the demo" }).click();
    await page.waitForURL("**/elections");
    await expect(votable(page).first()).toBeVisible();
  });
}

const demoRows = (t) =>
  t.sql(
    "demo member",
    `select u."emailVerified", u."membershipStatus", s.status, s."stripeSubscriptionId",
            (select count(*)::int from vote v where v."userId"=u.id) votes
     from "user" u left join subscription s on s."referenceId"=u.id where u.email='demo@example.com'`,
  );

async function voteFor(t, title, candidate) {
  const { page } = t;
  const election = card(page, "elections-content", title);
  await t.step(`open "${title}"`, () => election.getByRole("button", { name: "View details & Vote" }).click());
  const dialog = page.getByRole("dialog");
  await t.step(`pick ${candidate}, choose Vote`, async () => {
    await dialog.getByText(candidate, { exact: true }).click();
    await dialog.getByRole("button", { name: "Vote", exact: true }).click();
    await expect(dialog).toContainText(`submit your vote for ${candidate}`);
  });
  await t.step("choose Submit Vote", async () => {
    await dialog.getByRole("button", { name: "Submit Vote", exact: true }).click();
    await expect(page.getByText("Vote submitted successfully")).toBeVisible();
    await expect(election.getByRole("button", { name: "Vote submitted" })).toBeDisabled();
  });
}

// The app refuses a fourth sign-up (or sign-in) until 10 quiet seconds have passed since the last one,
// so count them across journeys the way the server does.
function pacer() {
  let count = 0;
  let last = 0;
  return async () => {
    if (Date.now() - last > 11_000) count = 0;
    else if (count === 3) {
      await new Promise((r) => setTimeout(r, 11_000 - (Date.now() - last)));
      count = 0;
    }
    count++;
    last = Date.now();
  };
}
const signUpTurn = pacer();
const signInTurn = pacer();

async function signUp(t, email, password) {
  const { page } = t;
  await t.step("open /signup", () => page.goto(`${BASE}/signup`));
  await t.step(`fill the form for ${email}`, async () => {
    await page.getByLabel("First Name").fill("Vera");
    await page.getByLabel("Last Name").fill("Fyer");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Phone Number").fill("613-555-0100");
    await page.getByRole("radio", { name: "General Membership" }).click();
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm Password").fill(password);
  });
  await t.step("choose Create Account", async () => {
    await signUpTurn();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL("**/email-verification**");
    await expect(page.getByRole("heading", { name: "Email Verification" })).toBeVisible();
  });
}

// Real Resend only delivers test mail to its own addresses.
const STAFF = state.mode === "services" ? "delivered+staff@resend.dev" : "staff@example.com";
const PASSWORD = "verify-password-123";

/** Site mode: staff are ordinary accounts listed in JOCA_ADMIN_EMAILS, so sign up once and sign in. */
async function staffSignIn(t) {
  const { page } = t;
  const existing = await t.sql("staff account", `select id from "user" where email=$1`, [STAFF]);
  if (!existing.length) await verifiedApplicant(t, STAFF);
  await signIn(t, STAFF);
}

async function signIn(t, email) {
  const { page } = t;
  await t.step(`sign in as ${email}`, async () => {
    await page.goto(`${BASE}/login`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await signInTurn();
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL(`${BASE}/`);
  });
}

/** How many applications the staff list and the bell should be showing. */
const waiting = async (t) =>
  (await t.sql("applications waiting",
    `select count(*)::int n from "user" u left join subscription s on s."referenceId"=u.id
     where u."emailVerified" and (u."membershipStatus"='pending_approval'
       or (u."membershipStatus"='approved' and s.status is distinct from 'active'))`))[0].n;

/** The link the verification email carries, signed with this run's secret. */
function verificationLink(email) {
  const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "HS256" })}.${b64({ email, iat: now, exp: now + 600 })}`;
  const signature = createHmac("sha256", state.authSecret).update(body).digest("base64url");
  return `${BASE}/api/auth/verify-email?token=${body}.${signature}&callbackURL=/pending`;
}

/** The page a verification link opens asks for the account's password. */
async function confirmPassword(page, password) {
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Verify email" }).click();
}

/** Signs up in a separate browser session, then opens the link the verification email would carry. */
async function verifiedApplicant(t, email = `verify-${Date.now()}@example.com`, linkFor = verificationLink) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signUp({ page, step: (_, action) => action() }, email, PASSWORD);
  await page.goto(await linkFor(email));
  await confirmPassword(page, PASSWORD);
  await expect(page.getByText("Application pending review")).toBeVisible();
  await context.close();
  const [user] = await t.sql("applicant", `select "emailVerified" from "user" where email=$1`, [email]);
  await t.check("applicant is verified", user?.emailVerified === true);
  return email;
}

// Each of these resolves to another origin in a browser.
const OFF_SITE = ["https://evil.example/", "//evil.example/", "/%5Cevil.example/", "/%09/evil.example/", "/%0A%5Cevil.example/", "/.//evil.example/", "/a/..//evil.example/"];

/** Stands in for the attacker's site, so a followed redirect lands somewhere we can see. */
const fakeAttacker = (page) =>
  page.context().route("http*://evil.example/**", (route) => route.fulfill({ contentType: "text/html", body: "attacker page" }));

/** Signed in already: the server component redirects straight away. */
async function redirectStaysHome(t) {
  const { page } = t;
  await fakeAttacker(page);
  for (const redirect of OFF_SITE) {
    await t.soft(`signed in, ?redirect=${redirect} stays on the app`, async () => {
      await t.step(`open /login?redirect=${redirect}`, () => page.goto(`${BASE}/login?redirect=${redirect}`));
      await page.waitForURL((url) => url.pathname !== "/login");
      expect(new URL(page.url()).origin).toBe(new URL(BASE).origin);
    });
  }
}

const journeys = {
  async "demo-lockdown"(t) {
    const { page } = t;
    const email = "visitor@example.com";
    const posted = [];
    page.on("request", (r) => r.method() === "POST" && r.url().includes("/api/auth/") && posted.push(new URL(r.url()).pathname));
    const post = (url, body) =>
      page.evaluate(async ([url, body]) =>
        (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).status,
        [url, body]);

    await t.step("open /signup", () => page.goto(`${BASE}/signup`));
    await t.soft("sign-up cannot be submitted", async () => {
      await expect(page.getByText("Sign-up is turned off in this demo")).toBeVisible();
      await expect(page.getByRole("button", { name: "Create Account" })).toBeDisabled();
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Email").press("Enter");
      await page.waitForTimeout(1000);
      expect(posted).toEqual([]);
    });
    await t.soft("the server refuses a direct sign-up", async () => {
      const status = await post("/api/auth/sign-up/email", {
        email, password: PASSWORD, name: "Vera Fyer", firstName: "Vera", lastName: "Fyer",
        phoneNumber: "613-555-0100", requestedPlan: "general-membership",
      });
      expect(status).toBe(403);
      expect(await t.sql("visitor rows", `select id from "user" where email=$1`, [email])).toEqual([]);
    });
    await t.step("open /login", () => page.goto(`${BASE}/login`));
    await t.soft("password sign-in is off and Try the demo is on", async () => {
      await expect(page.getByText("Password sign-in is turned off in this demo")).toBeVisible();
      await expect(page.getByRole("button", { name: "Sign In", exact: true })).toBeDisabled();
      await expect(page.getByRole("button", { name: "Try the demo" })).toBeEnabled();
    });
    await demoLogin(t);
    await redirectStaysHome(t);
    await t.step("open /account", () => page.goto(`${BASE}/account`));
    await t.soft("account changes are off", async () => {
      await expect(page.getByText("The demo account is shared, so changes are turned off.")).toBeVisible();
      for (const name of ["Save changes", "Update password", "Delete account"]) {
        await expect(page.getByRole("button", { name })).toBeDisabled();
      }
    });
    await t.soft("the server refuses a direct profile change", async () => {
      expect(await post("/api/auth/update-user", { firstName: "Visitor" })).toBe(403);
      expect(await t.sql("demo name", `select "firstName" from "user" where email='demo@example.com'`)).toEqual([{ firstName: "Demo" }]);
    });
    await t.soft("the server refuses a direct account deletion", async () => {
      expect(await post("/api/auth/delete-user", {})).toBe(403);
      expect(await t.sql("demo rows", `select count(*)::int n from "user" where email='demo@example.com'`)).toEqual([{ n: 1 }]);
    });
    // Everyone who tries the demo is signed in as the same member.
    const context = await browser.newContext({ userAgent: "another-visitor" });
    await demoLogin({ page: await context.newPage(), step: (_, action) => action() });
    const sessions = async () => (await t.sql("sessions", `select count(*)::int n from session`))[0].n;
    await t.soft("a visitor cannot see the other visitors", async () => {
      const list = await page.evaluate(async () => {
        const response = await fetch("/api/auth/list-sessions");
        return { status: response.status, body: await response.text() };
      });
      t.note(`- list-sessions: HTTP ${list.status}, shows the other visitor's browser: ${list.body.includes("another-visitor")}`);
      expect(list.status).toBe(403);
    });
    await t.soft("a visitor cannot sign the others out", async () => {
      const before = await sessions();
      for (const route of ["revoke-other-sessions", "revoke-sessions"]) {
        const status = await post(`/api/auth/${route}`, {});
        t.note(`- ${route}: HTTP ${status}, sessions ${before} before and ${await sessions()} after`);
        expect(status).toBe(403);
      }
      expect(await sessions()).toBe(before);
    });
    await context.close();
    await t.soft("the server sends no verification email", async () => {
      expect(await post("/api/auth/send-verification-email", { email })).toBe(403);
    });
    await t.step("sign out", async () => {
      expect(await post("/api/auth/sign-out", {})).toBe(200);
    });
  },

  async applications(t) {
    const { page } = t;
    const [rejected, removed, paying] = [await verifiedApplicant(t), await verifiedApplicant(t), await verifiedApplicant(t)];
    const applicant = (email) => page.locator('[data-slot="card"]').filter({ hasText: email });
    const confirm = (name) => page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();
    const shows = (message) => expect(page.getByText(message)).toBeVisible();
    // Resend refuses the dummy key, so every staff notification fails here.
    await t.soft("a refused staff notification is logged", async () => {
      const [{ id }] = await t.sql("notified applicant", `select id from "user" where email=$1`, [paying]);
      await expect.poll(() => fs.readFileSync(path.join(SKILL, ".run", "server.log"), "utf8"))
        .toContain(`Failed to notify JOCA of application for user ${id}`);
    });
    await staffSignIn(t);
    await t.step("open applications", () => page.goto(`${BASE}/admin/applications`));
    const bell = (name) => expect(page.getByRole("banner").getByRole("link", { name, exact: true })).toBeVisible();
    await t.soft("card buttons stay inside their cards", async () => {
      for (const width of [1280, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(applicant(paying)).toBeVisible();
        const spilled = await page.locator('[data-slot="card"]').evaluateAll((cards) =>
          cards.flatMap((c) => [...c.querySelectorAll("button")].filter((b) => {
            const [inner, outer] = [b.getBoundingClientRect(), c.getBoundingClientRect()];
            return inner.right > outer.right + 1 || inner.left < outer.left - 1;
          }).map((b) => b.textContent)));
        await t.step(`cards at ${width}px`, async () => {});
        expect(spilled, `at ${width}px`).toEqual([]);
      }
    });
    await page.setViewportSize({ width: 1280, height: 900 });

    const rejectFirst = () => t.step("reject the first applicant", async () => {
      await applicant(rejected).getByRole("button", { name: "Reject", exact: true }).click();
      await confirm("Reject");
      await expect(applicant(rejected).getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
    });
    await rejectFirst();
    await t.soft("staff are told the rejection email did not send", () => shows("Application rejected, but the email did not send. Tell the member directly."));
    const afterReject = await waiting(t);
    await t.soft("the bell follows the list after a rejection", () => bell(`${afterReject} applications needing attention`));
    await t.soft("a mistaken rejection can be undone", async () => {
      await t.step("reopen the rejected application", async () => {
        await applicant(rejected).getByRole("button", { name: "Reopen application" }).click({ timeout: 5_000 });
        await expect(applicant(rejected).getByRole("button", { name: "Approve", exact: true })).toBeVisible();
      });
      expect(await t.sql("reopened", `select "membershipStatus" from "user" where email=$1`, [rejected]))
        .toEqual([{ membershipStatus: "pending_approval" }]);
      await rejectFirst();
    });

    await t.step("delete the second applicant", async () => {
      await applicant(removed).getByRole("button", { name: "Delete account" }).click();
      await confirm("Yes, delete permanently");
      await expect(applicant(removed)).toHaveCount(0);
    });
    await t.soft("staff see the deletion confirmed", () => shows(/Deleted .* and cleaned up Stripe billing data/));

    // Approve cannot finish here (dummy Stripe key), so it must change nothing.
    await t.step("approve the third applicant", async () => {
      await applicant(paying).getByRole("button", { name: "Approve", exact: true }).click();
      await confirm("Approve");
      await expect(applicant(paying).locator("p.text-red-600")).toBeVisible();
    });
    await t.soft("a failed approval leaves the application pending", async () => {
      await page.reload();
      await expect(applicant(paying).getByRole("button", { name: "Approve", exact: true })).toBeVisible();
    });
    // Only a real Stripe account can reach "approved", so the throwaway database is told instead.
    await db.query(`update "user" set "membershipStatus"='approved', "approvedPlan"='general-membership' where email=$1`, [paying]);
    t.note(`- precondition written to the throwaway database: ${paying} approved`);
    await page.reload();
    await t.step("mark the e-Transfer received", async () => {
      await applicant(paying).getByRole("button", { name: "Mark Interac e-Transfer received" }).click();
      await expect(applicant(paying)).toHaveCount(0);
    });
    await t.soft("staff are told the activation email did not send", () => shows("Interac e-Transfer confirmed and membership is active, but the email did not send. Tell the member directly."));
    const atEnd = await waiting(t);
    await t.soft("the bell follows the list at the end", () => bell(`${atEnd} applications needing attention`));

    const rows = await t.sql(
      "outcomes",
      `select u.email, u."membershipStatus", s.status from "user" u
       left join subscription s on s."referenceId"=u.id where u.email = any($1)`,
      [[rejected, removed, paying]],
    );
    const of = (email) => rows.find((r) => r.email === email);
    await t.check("rejected, deleted and activated in the database",
      of(rejected)?.membershipStatus === "rejected" && !of(removed) && of(paying)?.status === "active");
    await page.context().clearCookies();
    await signIn(t, rejected);
    await t.soft("the rejected member is told on /pending", async () => {
      await t.step("open /pending as the rejected member", () => page.goto(`${BASE}/pending`));
      await expect(page.getByText("Application not approved")).toBeVisible();
    });
    // The demo refuses this (demo-lockdown). A real member must still be able to.
    await t.soft("a member can delete their own account", async () => {
      await t.step("delete the account from /account", async () => {
        await page.goto(`${BASE}/account`);
        await page.getByLabel("Confirm your password").fill(PASSWORD);
        await page.getByRole("button", { name: "Delete account" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Yes, delete my account" }).click();
        await page.waitForURL("**/goodbye");
      });
      expect(await t.sql("self-deleted member", `select id from "user" where email=$1`, [rejected])).toEqual([]);
    });
  },

  async "demo-login"(t) {
    const { page } = t;
    await page.goto(`${BASE}/login`);
    await t.check("banner is shown", await page.getByText("Not the official JOCA website").isVisible());
    await t.check("real contact details are hidden", !/yahoo\.ca|613-523-9085|McArthur|jamcottawa/.test(await page.content()));
    await demoLogin(t);
    const session = await page.evaluate(() => fetch("/api/auth/get-session").then((r) => r.json()));
    await t.check("browser session is the demo member", session?.user?.email === "demo@example.com");
    const [row] = await demoRows(t);
    await t.check("approved, verified, active subscription without Stripe",
      row.emailVerified && row.membershipStatus === "approved" && row.status === "active" && row.stripeSubscriptionId === null);
    await t.check("no votes after the first login", row.votes === 0);
    await voteFor(t, "Youth Committee Chair", "Casey Example");
    await t.check("one vote stored", (await demoRows(t))[0].votes === 1);
    await t.step("sign out from the account menu", async () => {
      await page.locator('header button[aria-haspopup="menu"]').click();
      await page.getByRole("menuitem", { name: "Sign Out" }).click();
      await page.waitForURL("**/login");
    });
    await demoLogin(t);
    await t.check("demo login again clears the votes", (await demoRows(t))[0].votes === 0);
    await t.check("every election is votable again", (await votable(page).count()) === 3);
  },

  async events(t) {
    const { page } = t;
    const [{ total, education }] = await t.sql("events",
      `select count(*)::int total, count(*) filter (where category='Education')::int education from event`);
    const details = page.getByRole("button", { name: "View details" });
    await t.step("open home", () => page.goto(BASE));
    await t.step("choose Events in the header", async () => {
      await page.getByRole("banner").getByRole("link", { name: "Events", exact: true }).click();
      await expect(details).toHaveCount(total);
    });
    await t.check("every image loads", await page.locator("img").evaluateAll(async (imgs) => {
      await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
      return imgs.every((i) => i.naturalWidth > 0);
    }));
    const picnic = card(page, "events-content", "Summer Family Picnic");
    const savedFilter = page.locator("button[aria-pressed]", { hasText: "Saved" });
    await t.soft("an event can be saved, filtered, kept after reload and unsaved", async () => {
      await t.step("save the picnic", async () => {
        await picnic.getByRole("button", { name: "Save", exact: true }).click();
        await expect(picnic.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
      });
      await t.step("reload and show saved events", async () => {
        await page.reload();
        await savedFilter.click();
        await expect(details).toHaveCount(1);
        await expect(page.getByText("Summer Family Picnic")).toBeVisible();
      });
      await t.step("unsave it", async () => {
        await picnic.getByRole("button", { name: "Saved", exact: true }).click();
        await expect(page.getByText("No saved events")).toBeVisible();
      });
      await page.getByRole("button", { name: "All", exact: true }).click();
    });
    await t.soft("times have a single space before a.m / p.m", async () => {
      // textContent, not the screen: HTML collapses a double space when it paints it.
      const times = (await page.getByTestId("events-content").textContent()).match(/\d{1,2}:\d{2}\s+[ap]\.m/g) ?? [];
      t.note(`- times in the page: ${JSON.stringify(times)}`);
      expect(times.length).toBeGreaterThan(0);
      expect(times.filter((time) => !/^\d{1,2}:\d{2} [ap]\.m$/.test(time))).toEqual([]);
    });
    const search = page.getByLabel("Search events");
    await t.step("search for picnic", async () => {
      await search.fill("picnic");
      await expect(details).toHaveCount(1);
      await expect(page.getByText("Summer Family Picnic")).toBeVisible();
    });
    await t.step("clear, filter by Education", async () => {
      await search.fill("");
      await page.getByRole("button", { name: "Education", exact: true }).click();
      await expect(details).toHaveCount(education);
    });
    await t.step("search for something absent", async () => {
      await search.fill("zzzz");
      await expect(page.getByText("No events found")).toBeVisible();
    });
    await t.step("clear, choose All, open the first event", async () => {
      await search.fill("");
      await page.getByRole("button", { name: "All", exact: true }).click();
      await details.first().click();
      await expect(page.getByRole("dialog")).toContainText("Location:");
    });
    await t.step("close with Escape", async () => {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
    });
  },

  async "date-hydration"(t) {
    // The server formats in its host's locale (en-US on Vercel), so browsers in other locales must still agree.
    const html = await (await fetch(`${BASE}/events`)).text();
    for (const locale of ["en-CA", "en-US", "fr-CA"]) {
      const context = await browser.newContext({ locale, viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto(`${BASE}/events`);
      await expect(page.getByRole("button", { name: "View details" }).first()).toBeVisible();
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(t.dir, `events-${locale}.png`) });
      const shown = await page.getByTestId("events-content").locator("> div").first().innerText();
      const date = shown.split("\n")[1];
      t.note(`- ${locale} browser shows: ${date}`);
      for (const error of errors) t.note(`- ${locale} error: ${error.slice(0, 200)}`);
      await t.soft(`${locale}: no hydration error`, async () => expect(errors).toEqual([]));
      await t.soft(`${locale}: the browser shows the date the server rendered`, async () => expect(html).toContain(`>${date}<`));
      await context.close();
    }
  },

  // Staff cards are client components that the server renders first, so both must format a date alike.
  async "admin-dates"(t) {
    const { page } = t;
    await verifiedApplicant(t);
    await staffSignIn(t);
    const storageState = await page.context().storageState();
    for (const route of ["applications", "members"]) {
      const shown = new Set();
      for (const [locale, timezoneId] of [["en-US", "America/Toronto"], ["en-CA", "Asia/Tokyo"], ["fr-CA", "UTC"]]) {
        const context = await browser.newContext({ storageState, locale, timezoneId, viewport: { width: 1280, height: 900 } });
        const other = await context.newPage();
        const errors = [];
        other.on("pageerror", (error) => errors.push(error.message));
        other.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        await other.goto(`${BASE}/admin/${route}`);
        const line = other.getByText(/^(Applied|Joined) /).first();
        await expect(line).toBeVisible();
        await other.waitForTimeout(1500);
        await other.screenshot({ path: path.join(t.dir, `${route}-${locale}.png`) });
        const text = await line.innerText();
        shown.add(text);
        t.note(`- ${route} in ${locale} ${timezoneId}: ${text}`);
        for (const error of errors) t.note(`- error: ${error.slice(0, 200)}`);
        await t.soft(`${route} ${locale} ${timezoneId}: no hydration error`, async () => expect(errors).toEqual([]));
        await context.close();
      }
      await t.soft(`${route}: every browser shows the same date`, async () => expect([...shown]).toHaveLength(1));
    }
  },

  async "security-headers"(t) {
    const expected = {
      "x-frame-options": "DENY",
      "content-security-policy": "frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    };
    for (const route of ["/", "/login", "/events", "/api/auth/get-session", "/joca1.jpg"]) {
      await t.soft(`${route} sends the security headers`, async () => {
        const response = await fetch(`${BASE}${route}`);
        const sent = Object.fromEntries(Object.keys(expected).map((name) => [name, response.headers.get(name)]));
        t.note(`- ${route}: HTTP ${response.status} ${JSON.stringify(sent)}`);
        expect(sent).toEqual(expected);
      });
    }
    await t.soft("another site cannot frame the sign-in page", async () => {
      // A second origin: the same server under its IP address.
      await t.page.goto(BASE.replace("localhost", "127.0.0.1"));
      await t.page.setContent(`<iframe src="${BASE}/login" width="800" height="600"></iframe>`);
      await t.page.waitForTimeout(1500);
      await expect(t.page.frameLocator("iframe").getByRole("button", { name: "Try the demo" })).toHaveCount(0);
      await t.page.screenshot({ path: path.join(t.dir, "framed.png") });
    });
  },

  async "vote-stale-ballot"(t) {
    const { page } = t;
    await demoLogin(t);
    // The candidate vanishes between the server's check and its insert. The trigger runs in the
    // same transaction as the insert, so the failed vote rolls the deletion back too.
    await db.query(`create function drop_candidate() returns trigger language plpgsql as $$
      begin delete from candidate where id = new."candidateId"; return new; end $$`);
    await db.query("create trigger drop_candidate before insert on vote for each row execute function drop_candidate()");
    try {
      const election = card(page, "elections-content", "Youth Committee Chair");
      const dialog = page.getByRole("dialog");
      await t.step("submit a vote as the candidate is removed", async () => {
        await election.getByRole("button", { name: "View details & Vote" }).click();
        await dialog.getByText("Casey Example", { exact: true }).click();
        await dialog.getByRole("button", { name: "Vote", exact: true }).click();
        await dialog.getByRole("button", { name: "Submit Vote", exact: true }).click();
        await expect(page.locator("[data-sonner-toast]")).toBeVisible();
      });
      await t.soft("the voter is told to reload", async () => {
        const toast = page.locator("[data-sonner-toast]");
        t.note(`- toast: ${(await toast.innerText()).slice(0, 120)}`);
        await expect(toast).toContainText("This election changed. Please reload and vote again.");
      });
      await t.check("no vote was stored", (await t.sql("votes", "select count(*)::int n from vote"))[0].n === 0);
    } finally {
      await db.query("drop trigger drop_candidate on vote");
      await db.query("drop function drop_candidate()");
    }
  },

  async elections(t) {
    const { page } = t;
    await t.step("open /elections logged out", async () => {
      await page.goto(`${BASE}/elections`);
      await expect(page.getByText("Not logged in")).toBeVisible();
    });
    await demoLogin(t);
    const [{ total }] = await t.sql("elections", "select count(*)::int total from election");
    await t.check("one card per election", (await votable(page).count()) === total);
    // Opened before the vote, so it still offers the ballot afterwards.
    const stale = await page.context().newPage();
    await stale.goto(`${BASE}/elections`);
    await expect(votable(stale)).toHaveCount(total);
    const search = page.getByLabel("Search elections");
    await t.step("search for youth", async () => {
      await search.fill("youth");
      await expect(votable(page)).toHaveCount(1);
    });
    await t.step("clear, filter by Referendum", async () => {
      await search.fill("");
      await page.getByRole("button", { name: "Referendum", exact: true }).click();
      await expect(votable(page)).toHaveCount(1);
      await page.getByRole("button", { name: "All", exact: true }).click();
    });
    await voteFor(t, "Youth Committee Chair", "Riley Demoson");
    const rows = await t.sql("stored vote",
      `select e.title, c.name from vote v join election e on e.id=v."electionId"
       join candidate c on c.id=v."candidateId" join "user" u on u.id=v."userId" where u.email='demo@example.com'`);
    await t.check("vote row names the election and candidate",
      rows.length === 1 && rows[0].title === "Youth Committee Chair" && rows[0].name === "Riley Demoson");
    await t.soft("a second tab cannot vote again", async () => {
      await card(stale, "elections-content", "Youth Committee Chair")
        .getByRole("button", { name: "View details & Vote" }).click();
      const dialog = stale.getByRole("dialog");
      await dialog.getByText("Casey Example", { exact: true }).click();
      await dialog.getByRole("button", { name: "Vote", exact: true }).click();
      await dialog.getByRole("button", { name: "Submit Vote", exact: true }).click();
      const toast = stale.locator("[data-sonner-toast]");
      await expect(toast).toBeVisible();
      t.note(`- second tab toast: ${(await toast.innerText()).slice(0, 80)}`);
      await expect(toast).toContainText("You have already voted in this election.");
      expect(await t.sql("votes after second tab", "select count(*)::int n from vote")).toEqual([{ n: 1 }]);
    });
    await stale.close();
    await t.step("reload", async () => {
      await page.reload();
      await expect(card(page, "elections-content", "Youth Committee Chair")
        .getByRole("button", { name: "Vote submitted" })).toBeDisabled();
    });
  },

  async "login-redirect"(t) {
    const { page } = t;
    await fakeAttacker(page);
    const email = await verifiedApplicant(t);
    const signInAt = async (redirect) => {
      await page.context().clearCookies();
      await t.step(`sign in from /login?redirect=${redirect}`, async () => {
        await page.goto(`${BASE}/login?redirect=${redirect}`);
        await page.getByLabel("Email").fill(email);
        await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
        await signInTurn();
        await page.getByRole("button", { name: "Sign In", exact: true }).click();
        await page.waitForURL((url) => url.pathname !== "/login");
        await page.waitForTimeout(1500);
      });
    };
    await t.soft("a same-origin redirect is followed", async () => {
      await signInAt("/events%3Ffrom%3Dlogin");
      expect(page.url()).toBe(`${BASE}/events?from=login`);
    });
    await t.soft("signing in from an off-site redirect stays on the app", async () => {
      await signInAt("/%5Cevil.example/");
      expect(new URL(page.url()).origin).toBe(new URL(BASE).origin);
    });
    await redirectStaysHome(t);
    await t.soft("confirming an email from an off-site callbackURL stays on the app", async () => {
      const applicant = `verify-${Date.now()}-confirm@example.com`;
      await page.context().clearCookies();
      await signUp(t, applicant, PASSWORD);
      const link = verificationLink(applicant)
        .replace("/api/auth/verify-email", "/email-verification/confirm")
        .replace("callbackURL=/pending", "callbackURL=/%5Cevil.example/");
      await t.step("open the confirmation page with an off-site callbackURL", async () => {
        await page.goto(link);
        await confirmPassword(page, PASSWORD);
        await page.waitForURL((url) => url.pathname !== "/email-verification/confirm");
      });
      expect(page.url()).toBe(`${BASE}/pending`);
    });
  },

  async "signup-again"(t) {
    const email = `verify-${Date.now()}@example.com`;
    const signUpElsewhere = async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      await signUp({ page, step: (_, action) => action() }, email, PASSWORD);
      await context.close();
    };
    const rows = () => t.sql("rows for the email",
      `select u.id, u."membershipStatus", s.status subscription from "user" u
       left join subscription s on s."referenceId"=u.id where u.email=$1`, [email]);

    await t.step("sign up, then sign up again", async () => {
      await signUpElsewhere();
    });
    const [first] = await rows();
    await signUpElsewhere();
    const [second] = await rows();
    await t.check("an untouched unverified sign-up is replaced", second.id !== first.id);

    // Staff can only approve an unverified account when verification is skipped, so the database is told.
    await db.query(`update "user" set "membershipStatus"='approved', "approvedPlan"='general-membership' where id=$1`, [second.id]);
    t.note("- precondition written to the throwaway database: unverified account approved");
    await signUpElsewhere();
    const [approved] = await rows();
    await t.soft("an approved account survives another sign-up", async () =>
      expect(approved).toEqual({ id: second.id, membershipStatus: "approved", subscription: null }));

    await db.query(`update "user" set "membershipStatus"='pending_approval', "approvedPlan"=null where id=$1`, [approved.id]);
    await db.query(`insert into subscription (id, plan, "referenceId", status, "updatedAt")
      values ($1, 'general-membership', $2, 'active', now())`, [`sub-${approved.id}`, approved.id]);
    t.note("- precondition written to the throwaway database: the account has a subscription");
    await signUpElsewhere();
    await t.soft("an account with a subscription survives another sign-up", async () =>
      expect((await rows())[0]).toMatchObject({ id: approved.id, subscription: "active" }));
  },

  async "payment-pending"(t) {
    const { page } = t;
    const email = await verifiedApplicant(t);
    await signIn(t, email);
    const success = page.getByText("Payment Successful!");
    const [{ id }] = await t.sql("member", `select id from "user" where email=$1`, [email]);
    await t.step("open /payment/success before any webhook", async () => {
      await page.goto(`${BASE}/payment/success`);
      await expect(page.getByText("Payment Pending")).toBeVisible();
    });
    await t.soft("the member is not asked to pay again", () =>
      expect(page.getByRole("link", { name: "Try Again" })).toHaveCount(0));
    // Only Stripe's webhook can activate a card payment, so the throwaway database is told instead.
    await db.query(`insert into subscription (id, plan, "referenceId", status, "updatedAt")
      values ($1, 'general-membership', $2, 'active', now())`, [`sub-${id}`, id]);
    t.note("- precondition written to the throwaway database: subscription activated, as the webhook would");
    await t.soft("the page updates without a reload", () =>
      t.step("wait without reloading", () => expect(success).toBeVisible({ timeout: 15_000 })));
    await db.query(`delete from subscription where "referenceId"=$1`, [id]);
    await t.soft("it stops checking and says not to pay twice", async () => {
      await page.reload();
      await expect(page.getByText("do not pay again")).toBeVisible({ timeout: 45_000 });
      await t.step("after the checks run out", async () => {});
    });
  },

  // Someone else signing up with your address must not get an account you then verify for them.
  async "signup-takeover"(t) {
    const { page } = t;
    const email = `verify-${Date.now()}@example.com`;
    const [owner, stranger] = ["owner-password-123", "stranger-password-456"];
    const signUpWith = async (password) => {
      const context = await browser.newContext();
      const other = await context.newPage();
      await signUp({ page: other, step: (_, action) => action() }, email, password);
      await context.close();
    };
    const signInStatus = async (password) => {
      await signInTurn();
      const response = await fetch(`${BASE}/api/auth/sign-in/email`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE },
        body: JSON.stringify({ email, password }),
      });
      return response.status;
    };
    const verified = async () =>
      (await t.sql("account", `select "emailVerified" from "user" where email=$1`, [email]))[0].emailVerified;

    await signUpWith(owner);
    await signUpWith(stranger);
    // The link in the owner's inbox names only the address, whichever sign-up sent it.
    await t.step("the owner opens the verification link", () => page.goto(verificationLink(email)));
    await t.soft("the owner's password does not confirm the stranger's sign-up", async () => {
      await confirmPassword(page, owner);
      await expect(page.getByRole("alert").filter({ hasText: "doesn't match" })).toBeVisible();
    });
    await t.soft("the stranger cannot sign in", async () => {
      const status = await signInStatus(stranger);
      t.note(`- stranger sign-in: HTTP ${status}`);
      expect(status).not.toBe(200);
      expect(await verified()).toBe(false);
    });

    await t.soft("the owner can take the address back", async () => {
      await signUpWith(owner);
      await t.step("open the new link and enter the password", async () => {
        await page.context().clearCookies();
        await page.goto(verificationLink(email));
        await confirmPassword(page, owner);
        await expect(page.getByText("Application pending review")).toBeVisible();
      });
      expect(await verified()).toBe(true);
      expect(await signInStatus(stranger)).toBe(401);
    });
  },

  async signup(t) {
    const { page } = t;
    const email = `verify-${Date.now()}@example.com`;
    const password = "verify-password-123";
    await signUp(t, email, password);
    const [user] = await t.sql("new user",
      `select "emailVerified", "membershipStatus", "requestedPlan" from "user" where email=$1`, [email]);
    await t.check("stored unverified and pending approval",
      user && !user.emailVerified && user.membershipStatus === "pending_approval" && user.requestedPlan === "general-membership");
    await t.step("try to sign in before verifying", async () => {
      await page.goto(`${BASE}/login`);
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await signInTurn();
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await page.waitForURL("**/email-verification**");
    });
    const session = await page.evaluate(() => fetch("/api/auth/get-session").then((r) => r.json()));
    await t.check("still signed out", !session?.user);
    await t.step("ask for the email again", () =>
      page.getByRole("button", { name: "Resend Verification Email" }).click());
    // The Resend key is a dummy, so nothing can have been sent.
    await t.soft("the failed resend is not reported as sent", async () => {
      await expect(page.getByText("Failed to resend verification email.")).toBeVisible();
      await expect(page.getByText("Verification email sent.")).toHaveCount(0);
    });
  },

  async "staff-admin"(t) {
    const { page } = t;
    await t.step("open /admin/members logged out", async () => {
      await page.goto(`${BASE}/admin/members`);
      await page.waitForURL("**/login");
    });
    const email = `verify-${Date.now()}@example.com`;
    await signUp(t, email, "verify-password-123");
    await staffSignIn(t);
    await t.step("account menu, Applications", async () => {
      await page.locator('header button[aria-haspopup="menu"]').click();
      await page.getByRole("menuitem", { name: "Applications" }).click();
      await expect(page.getByRole("heading", { name: "Membership applications" })).toBeVisible();
    });
    // The heading renders before the list does, so wait for a card that must be there.
    await expect(page.locator('[data-slot="card"]').filter({ hasText: STAFF })).toBeVisible();
    await t.check("unverified applicant is not listed", !(await page.content()).includes(email));
    await t.step("choose Manage members", async () => {
      await page.getByRole("link", { name: "Manage members" }).click();
      await expect(page.getByLabel("Search by name or email")).toBeVisible();
    });
    await t.step("search for the applicant", async () => {
      await page.getByLabel("Search by name or email").fill(email);
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page.getByText(/Showing 1 of 1 member matching/)).toBeVisible();
    });
    await t.step("delete the account and confirm", async () => {
      await page.getByRole("button", { name: "Delete account" }).click();
      await page.getByRole("button", { name: "Yes, delete permanently" }).click();
      await expect(page.getByText("No members matched that search.")).toBeVisible();
    });
    await t.soft("staff see the deletion confirmed", () =>
      expect(page.getByText(/Deleted .* and cleaned up Stripe billing data/)).toBeVisible());
    const rows = await t.sql("deleted user", `select id from "user" where email=$1`, [email]);
    await t.check("user row is gone", rows.length === 0);
  },
};

/** `up services` only: real Stripe test mode and real Resend, on the throwaway database. */
journeys.membership = async (t) => {
  const { page } = t;
  const { parse } = require("dotenv");
  const local = Object.assign({}, ...[".env", ".env.local"].map((f) => path.join(APP, f))
    .filter((f) => fs.existsSync(f)).map((f) => parse(fs.readFileSync(f))));
  if (!local.STRIPE_SECRET_KEY?.startsWith("sk_test_")) throw new Error("Stripe test key only");
  const stripe = new (require("stripe"))(local.STRIPE_SECRET_KEY);
  const resend = new (require("resend").Resend)(local.RESEND_API_KEY);

  // The link from the email Resend accepted, not one signed here.
  const emailedLink = async (to) => {
    let sent;
    await expect.poll(async () => {
      const list = await resend.emails.list({ limit: 20 });
      sent = list.data?.data?.find((m) => m.to.includes(to) && /verify/i.test(m.subject));
      return Boolean(sent);
    }, { timeout: 30_000, intervals: [2_000] }).toBe(true);
    const { data } = await resend.emails.get(sent.id);
    return data.html.match(/href="([^"]*\/api\/auth\/verify-email[^"]*)"/)[1].replaceAll("&amp;", "&");
  };
  const email = await verifiedApplicant(t, `delivered+member-${Date.now()}@resend.dev`, emailedLink);
  const stored = async () => (await t.sql("member",
    `select u.id, u."membershipStatus", u."stripeCustomerId", s.status from "user" u
     left join subscription s on s."referenceId"=u.id where u.email=$1`, [email]))[0];
  try {
    await staffSignIn(t);
    await t.step("approve the application", async () => {
      await page.goto(`${BASE}/admin/applications`);
      const application = page.locator('[data-slot="card"]').filter({ hasText: email });
      await application.getByRole("button", { name: "Approve", exact: true }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByText("Payment options have been emailed to the member.")).toBeVisible({ timeout: 30_000 });
    });
    await t.check("approved, with a Stripe customer", (await stored()).membershipStatus === "approved" && !!(await stored()).stripeCustomerId);

    await t.soft("staff can change the plan before the member pays", async () => {
      const application = page.locator('[data-slot="card"]').filter({ hasText: email });
      await t.step("change the plan to Family", async () => {
        await application.getByRole("combobox").click({ timeout: 5_000 });
        await page.getByRole("option", { name: "Family Membership" }).click();
        await application.getByRole("button", { name: "Change plan" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Change plan", exact: true }).click();
        await expect(page.getByText("new payment options have been emailed")).toBeVisible({ timeout: 30_000 });
      });
      expect(await t.sql("changed plan",
        `select u."approvedPlan", s.plan, s.status from "user" u join subscription s on s."referenceId"=u.id where u.email=$1`, [email]))
        .toEqual([{ approvedPlan: "family-membership", plan: "family-membership", status: "incomplete" }]);
      const open = await stripe.checkout.sessions.list({ customer: (await stored()).stripeCustomerId, status: "open" });
      expect(open.data.length, "only the new Checkout Session stays open").toBe(1);
    });

    await t.soft("the approval email fits a 640px screen", async () => {
      const list = await resend.emails.list({ limit: 20 });
      const sent = list.data?.data?.find((m) => m.to.includes(email) && /approved/i.test(m.subject));
      expect(sent, "approval email listed by Resend").toBeTruthy();
      const { data } = await resend.emails.get(sent.id);
      await page.setViewportSize({ width: 640, height: 760 });
      await t.step("approval email", () => page.setContent(data.html));
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(640);
    });
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.context().clearCookies();
    await signIn(t, email);
    await t.step("open /payment", async () => {
      await page.goto(`${BASE}/payment`);
      await expect(page.getByRole("button", { name: "Pay with card" })).toBeVisible();
    });
    await t.step("pay with Stripe's test card", async () => {
      await page.getByRole("button", { name: "Pay with card" }).click();
      await page.waitForURL("https://checkout.stripe.com/**", { timeout: 30_000 });
      // The payment form lives in a Stripe Elements frame.
      await page.waitForTimeout(9000);
      const form = page.frames().find((f) => f.url().includes("elements-inner-habanero"));
      await form.getByTestId("payment-accordion-wrapper").getByText("Card", { exact: true }).click({ force: true });
      await form.locator("#payment-numberInput").fill("4242424242424242");
      await form.locator("#payment-expiryInput").fill("12 / 30");
      await form.locator("#payment-cvcInput").fill("123");
      await form.locator("#payment-nameInput").fill("Vera Fyer");
      const country = form.locator("#payment-countryInput");
      if (await country.count()) await country.selectOption("CA");
      const postal = form.locator("#payment-postalCodeInput");
      if (await postal.count()) await postal.fill("K1P 1J1");
      const save = form.locator("#payment-linkOptInInput");
      if (await save.count() && await save.isChecked()) await save.uncheck({ force: true });
      await form.getByTestId("payment-form-submit-button").click();
      await page.waitForURL(`${BASE}/payment/success**`, { timeout: 60_000 });
    });
    await t.soft("before the webhook the member sees Payment Pending", () =>
      expect(page.getByText("Payment Pending")).toBeVisible());

    // Stripe cannot reach localhost, so hand its event to the app the way `stripe listen` would.
    const { id } = await stored();
    let event;
    for (let i = 0; !event && i < 20; i++) {
      const events = await stripe.events.list({ type: "checkout.session.completed", limit: 10 });
      event = events.data.find((e) => e.data.object.client_reference_id === id);
      if (!event) await page.waitForTimeout(1500);
    }
    await t.check("Stripe recorded the completed checkout", !!event);
    const payload = JSON.stringify(event);
    const response = await fetch(`${BASE}/api/auth/stripe/webhook`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret: state.webhookSecret }),
      },
      body: payload,
    });
    await t.check("the webhook is accepted and the subscription is active",
      response.status === 200 && (await stored()).status === "active");
    await t.soft("the success page updates on its own once the webhook lands", async () => {
      await t.step("wait without reloading", () =>
        expect(page.getByText("Payment Successful!")).toBeVisible({ timeout: 15_000 }));
    });
    await page.reload();
    await t.soft("/payment and /pending now lead to the success page", async () => {
      for (const route of ["/payment", "/pending"]) {
        await page.goto(`${BASE}${route}`);
        await page.waitForURL(`${BASE}/payment/success`);
      }
    });
    await t.step("open elections", () => page.goto(`${BASE}/elections`));
    await voteFor(t, "Youth Committee Chair", "Riley Demoson");
    const votes = await t.sql("member votes", `select count(*)::int n from vote where "userId"=$1`, [id]);
    await t.check("one vote stored", votes[0].n === 1);
  } finally {
    const customer = (await stored())?.stripeCustomerId;
    if (customer) {
      await stripe.customers.del(customer);
      t.note("- deleted the Stripe test customer");
    }
  }
};

/* ---------- runner ---------- */

// Demo mode turns sign-up off, so journeys that need it run against `instance.mjs up site`.
const MODES = {
  "demo-login": ["demo"],
  "demo-lockdown": ["demo"],
  "vote-stale-ballot": ["demo"],
  "date-hydration": ["demo", "site"],
  elections: ["demo"],
  events: ["demo", "site"],
  signup: ["site"],
  "signup-takeover": ["site"],
  "admin-dates": ["site"],
  "security-headers": ["demo"],
  "payment-pending": ["site"], "signup-again": ["site"],
  "login-redirect": ["site"],
  "staff-admin": ["site"],
  applications: ["site"],
  membership: ["services"],
};
const mode = state.mode ?? "demo";
const wanted = process.argv.slice(2);
const names = wanted.includes("all") ? Object.keys(journeys).filter((n) => MODES[n].includes(mode)) : wanted;
const wrong = names.filter((n) => MODES[n] && !MODES[n].includes(mode));
if (wrong.length) {
  const needed = MODES[wrong[0]][0];
  console.error(`${wrong.join(", ")} cannot run in ${mode} mode. Restart with \`instance.mjs up${needed === "demo" ? "" : ` ${needed}`}\`.`);
  process.exit(2);
}
if (wanted.includes("all")) {
  console.log(`${mode} mode. Not run here: ${Object.keys(journeys).filter((n) => !names.includes(n)).join(", ")}`);
}
if (!names.length || names.some((n) => !journeys[n])) {
  console.error(`usage: node drive.mjs all | ${Object.keys(journeys).join(" ")}`);
  process.exit(2);
}

const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
const EVIDENCE = path.join(SKILL, "evidence", `${stamp}-${state.commit}-${state.mode}`);
const db = new Client({ connectionString: state.databaseUrl });
await db.connect();
const browser = await chromium.launch();
const summary = [`# Verification ${stamp}`, "", `commit ${state.commit}, ${mode} mode, ${state.baseURL}`, ""];
let failed = false;

for (const [index, name] of names.entries()) {
  const dir = path.join(EVIDENCE, name);
  fs.mkdirSync(dir, { recursive: true });
  const log = [];
  const note = (line) => log.push(line);
  // The app's rate limit counts per client address and forgets only after a quiet minute, so a
  // whole run from one address is refused partway. Not in services mode: its one journey visits
  // Stripe, which an extra header would break.
  const address = mode === "services" ? {} : { extraHTTPHeaders: { "x-forwarded-for": `10.0.0.${index + 1}` } };
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...address });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => m.type() === "error" && note(`- browser console error: ${m.text()}`));
  page.on("response", (r) => r.status() >= 500 && note(`- HTTP ${r.status()} ${r.url()}`));
  let count = 0;
  const softFailures = [];
  const shot = async (label) => {
    const base = `${String(++count).padStart(2, "0")}-${label.replace(/[^a-z0-9]+/gi, "-").slice(0, 50)}`;
    await page.screenshot({ path: path.join(dir, `${base}.png`) });
    fs.writeFileSync(path.join(dir, `${base}.aria.yml`), await page.locator("body").ariaSnapshot());
    return base;
  };
  const t = {
    page,
    dir,
    note,
    async step(label, action) {
      note(`- step: ${label}`);
      await action();
      // Let dialog and toast animations finish so the screenshot shows the resulting state.
      await page.waitForTimeout(350);
      note(`  - at ${new URL(page.url()).pathname}, captured ${await shot(label)}`);
    },
    async check(label, ok) {
      note(`- ${ok ? "PASS" : "FAIL"}: ${label}`);
      if (!ok) throw new Error(`check failed: ${label}`);
    },
    /** Records a failure and carries on, so one broken message does not hide the next. */
    async soft(label, action) {
      try {
        await action();
        note(`- PASS: ${label}`);
      } catch (error) {
        softFailures.push(label);
        note(`- FAIL: ${label} | ${error.message.split("\n")[0]}`);
        await shot(`fail ${label}`);
      }
    },
    async sql(label, query, params) {
      const { rows } = await db.query(query, params);
      note(`- db ${label}: ${JSON.stringify(rows)}`);
      return rows;
    },
  };
  let result = "PASS";
  try {
    await journeys[name](t);
    if (softFailures.length) throw new Error(`failed: ${softFailures.join("; ")}`);
  } catch (error) {
    failed = true;
    result = "FAIL";
    note(`- FAILED: ${error.message.split("\n").slice(0, 6).join(" | ")}`);
    await shot("failure").catch(() => {});
  }
  await context.close();
  fs.writeFileSync(path.join(dir, "log.md"), `# ${name}: ${result}\n\n${log.join("\n")}\n`);
  summary.push(`- ${name}: ${result}`);
  console.log(`${result} ${name}`);
  if (result === "FAIL") console.log(log.slice(-6).join("\n"));
}

await browser.close();
await db.end();
fs.copyFileSync(path.join(SKILL, ".run", "server.log"), path.join(EVIDENCE, "server.log"));
fs.writeFileSync(path.join(EVIDENCE, "summary.md"), summary.join("\n") + "\n");
console.log(`evidence: ${EVIDENCE}`);
process.exit(failed ? 1 : 0);
