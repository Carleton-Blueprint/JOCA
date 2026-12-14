// Local development without a Resend key: the approval link must be reachable and
// staff must not be told an email went out. Needs `instance.mjs up`. From the repo root:
//   bun test ./.claude/skills/verify-joca/helpers/no-resend.test.ts
import { afterAll, expect, mock, spyOn, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const SKILL = path.resolve(import.meta.dir, "..");
const APP = path.resolve(SKILL, "../../../joca-app");
const state = JSON.parse(fs.readFileSync(path.join(SKILL, ".run/state.json"), "utf8"));
if (!/@127\.0\.0\.1:/.test(state.databaseUrl)) throw new Error("local throwaway database only");
Object.assign(process.env, {
  DATABASE_URL: state.databaseUrl,
  STRIPE_SECRET_KEY: "sk_test_verify_dummy",
  BETTER_AUTH_URL: state.baseURL,
  BETTER_AUTH_SECRET: state.authSecret,
  JOCA_APPROVALS_EMAIL: "staff@example.com",
});

class FakeStripe {
  customers = { create: async () => ({ id: `cus_fake_${crypto.randomUUID()}` }), update: async () => ({}) };
  prices = { list: async () => ({ data: [{ id: "price_fake" }] }) };
  checkout = { sessions: { create: async () => ({ url: "https://checkout.example/fake" }) } };
}
mock.module(Bun.resolveSync("stripe", path.join(APP, "src/lib")), () => ({ default: FakeStripe }));
// What lib/resend.ts exports in development when RESEND_API_KEY is unset.
mock.module(path.join(APP, "src/lib/resend.ts"), () => ({ EMAIL_FROM: "staff@example.com", resend: null }));

const prisma: any = (await import(path.join(APP, "src/lib/prisma.ts"))).default;
const { notifyJocaOfMembershipApplication } = await import(path.join(APP, "src/lib/membership-notify.ts"));
const { approveMembershipApplication } = await import(path.join(APP, "src/lib/membership-checkout.ts"));
const { verifyMembershipApprovalToken } = await import(path.join(APP, "src/lib/membership-approval-token.ts"));

const id = `no-resend-${crypto.randomUUID()}`;
await prisma.user.create({
  data: {
    id, name: "Vera Fyer", firstName: "Vera", lastName: "Fyer", email: `${id}@example.com`,
    emailVerified: true, phoneNumber: "613-555-0100", requestedPlan: "general-membership",
  },
});
afterAll(async () => {
  await prisma.user.delete({ where: { id } });
});

test("the staff approval link is printed to the console", async () => {
  const lines: string[] = [];
  const record = (...args: unknown[]) => void lines.push(args.join(" "));
  const spies = (["info", "warn", "log"] as const).map((name) => spyOn(console, name).mockImplementation(record));
  await notifyJocaOfMembershipApplication(id);
  spies.forEach((spy) => spy.mockRestore());

  const token = lines.join("\n").match(/\/admin\/approve-membership\?token=([\w%-]+)/)?.[1];
  expect(token, "an approval link in the log").toBeTruthy();
  expect(verifyMembershipApprovalToken(decodeURIComponent(token!))).toEqual({ userId: id });
});

test("approval reports that no email was sent", async () => {
  expect(await approveMembershipApplication({ userId: id, planId: "general-membership" }))
    .toEqual({ checkoutUrl: "https://checkout.example/fake", emailSent: false });
});
