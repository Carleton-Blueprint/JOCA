// Approval, rejection and e-Transfer rules, run against the throwaway database with only Stripe and Resend faked.
// Needs `instance.mjs up`. From the repo root:
//   bun test ./.claude/skills/verify-joca/helpers/approval.test.ts
import { afterAll, beforeAll, expect, mock, test } from "bun:test";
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
});

// What the two outside services do on the next call.
const outside = { stripe: "ok", price: "ok", email: "ok" };
const sent: string[] = [];
const checkouts: { id: string; customer: string; status: "open" | "expired" }[] = [];
// Customers Stripe already holds an active subscription for.
const paidCustomers = new Set<string>();

// Every customer the app creates or changes in Stripe.
const customerWrites: string[] = [];

class FakeStripe {
  customers = {
    create: async () => {
      if (outside.stripe === "down") throw new Error("Stripe is down");
      customerWrites.push("create");
      return { id: `cus_fake_${crypto.randomUUID()}` };
    },
    update: async () => {
      customerWrites.push("update");
      return {};
    },
  };
  // Like the SDK's list: awaitable, and async iterable.
  subscriptions = {
    list: ({ customer, status }: { customer: string; status: string }) => {
      const data = status === "active" && paidCustomers.has(customer) ? [{ id: "sub_fake_paid" }] : [];
      return Object.assign(Promise.resolve({ data }), {
        async *[Symbol.asyncIterator]() {
          yield* data;
        },
      });
    },
    cancel: async () => ({}),
  };
  prices = { list: async () => ({ data: outside.price === "ok" ? [{ id: "price_fake" }] : [] }) };
  checkout = {
    sessions: {
      create: async ({ customer }: { customer: string }) => {
        checkouts.push({ id: `cs_fake_${crypto.randomUUID()}`, customer, status: "open" });
        return { url: "https://checkout.example/fake" };
      },
      list: async (query: { customer: string; status: string }) => ({
        data: checkouts.filter((s) => s.customer === query.customer && s.status === query.status),
      }),
      expire: async (id: string) => {
        checkouts.find((s) => s.id === id)!.status = "expired";
      },
    },
  };
}
mock.module(Bun.resolveSync("stripe", path.join(APP, "src/lib")), () => ({ default: FakeStripe }));
mock.module(path.join(APP, "src/lib/resend.ts"), () => ({
  EMAIL_FROM: "staff@example.com",
  resend: {
    emails: {
      // Same shape as the real SDK, which returns errors instead of throwing.
      send: async ({ to }: { to: string }) => {
        if (outside.email === "rejected") {
          return { data: null, error: { name: "validation_error", message: "You can only send testing emails to your own email address" } };
        }
        sent.push(to);
        return { data: { id: "email_fake" }, error: null };
      },
    },
  },
}));

let prisma: any;
let approve: (params: { userId: string; planId: string }) => Promise<unknown>;
let reject: (params: { userId: string }) => Promise<unknown>;
let confirmEtransfer: (params: { userId: string }) => Promise<unknown>;
let reopen: (params: { userId: string }) => Promise<unknown>;
let changePlan: (params: { userId: string; planId: string }) => Promise<unknown>;
let checkout: (params: { userId: string }) => Promise<unknown>;
const created: string[] = [];

beforeAll(async () => {
  prisma = (await import(path.join(APP, "src/lib/prisma.ts"))).default;
  const rules = await import(path.join(APP, "src/lib/membership-checkout.ts"));
  approve = rules.approveMembershipApplication;
  reject = rules.rejectMembershipApplication;
  confirmEtransfer = rules.confirmEtransferPayment;
  reopen = rules.reopenMembershipApplication;
  changePlan = rules.changeApprovedPlan;
  checkout = rules.createMembershipCheckoutUrl;
});
afterAll(async () => {
  await prisma.subscription.deleteMany({ where: { referenceId: { in: created } } });
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

async function applicant() {
  const id = crypto.randomUUID();
  created.push(id);
  Object.assign(outside, { stripe: "ok", price: "ok", email: "ok" });
  return prisma.user.create({
    data: {
      id, name: "Vera Fyer", firstName: "Vera", lastName: "Fyer", email: `approval-${id}@example.com`,
      emailVerified: true, phoneNumber: "613-555-0100", requestedPlan: "general-membership",
      membershipStatus: "pending_approval",
    },
  });
}
const stored = (id: string) =>
  prisma.user.findUnique({ where: { id }, select: { membershipStatus: true, approvedPlan: true } });
const pending = { membershipStatus: "pending_approval", approvedPlan: null };
const approveIt = (id: string) => approve({ userId: id, planId: "general-membership" });

for (const [name, fault] of [
  ["Stripe is down", { stripe: "down" }],
  ["the plan has no Stripe price", { price: "missing" }],
  ["Resend refuses the email", { email: "rejected" }],
] as const) {
  test(`when ${name}, the application stays pending and can be approved again`, async () => {
    const user = await applicant();
    Object.assign(outside, fault);
    await expect(approveIt(user.id)).rejects.toThrow();
    expect(await stored(user.id)).toEqual(pending);

    Object.assign(outside, { stripe: "ok", price: "ok", email: "ok" });
    await approveIt(user.id);
    expect(await stored(user.id)).toEqual({ membershipStatus: "approved", approvedPlan: "general-membership" });
    expect(sent).toContain(user.email);
  });
}

const openCheckouts = async (userId: string) => {
  const { stripeCustomerId } = await prisma.user.findUnique({ where: { id: userId } });
  return checkouts.filter((s) => s.customer === stripeCustomerId && s.status === "open");
};
const subscriptionOf = (userId: string) => prisma.subscription.findUnique({ where: { referenceId: userId } });

test("a failed approval leaves no checkout or subscription behind", async () => {
  const user = await applicant();
  outside.email = "rejected";
  await expect(approveIt(user.id)).rejects.toThrow("did not send");
  expect(await openCheckouts(user.id)).toEqual([]);
  expect(await subscriptionOf(user.id)).toBeNull();
});

test("a failed approval puts an earlier subscription back", async () => {
  const user = await applicant();
  const earlier = await prisma.subscription.create({
    data: {
      id: crypto.randomUUID(), referenceId: user.id, plan: "senior-membership", status: "canceled",
      stripeSubscriptionId: "sub_fake_old", billingInterval: "year",
    },
  });
  outside.email = "rejected";
  await expect(approveIt(user.id)).rejects.toThrow("did not send");
  const { updatedAt: _, ...after } = await subscriptionOf(user.id);
  const { updatedAt: __, ...before } = earlier;
  expect(after).toEqual({ ...before, stripeCustomerId: after.stripeCustomerId });
});

test("a rejected application can be reopened and then approved", async () => {
  const user = await applicant();
  await reject({ userId: user.id });
  await reopen({ userId: user.id });
  expect(await stored(user.id)).toEqual(pending);
  await approveIt(user.id);
  expect(await stored(user.id)).toEqual({ membershipStatus: "approved", approvedPlan: "general-membership" });
  await expect(reopen({ userId: user.id })).rejects.toThrow("Only a rejected application");
});

const toFamily = (userId: string) => changePlan({ userId, planId: "family-membership" });

test("changing an approved plan replaces the checkout", async () => {
  const user = await applicant();
  await approveIt(user.id);
  const [old] = await openCheckouts(user.id);
  expect(await toFamily(user.id)).toEqual({ emailSent: true });
  expect(await stored(user.id)).toEqual({ membershipStatus: "approved", approvedPlan: "family-membership" });
  expect((await subscriptionOf(user.id)).plan).toBe("family-membership");
  expect(old.status).toBe("expired");
  expect(await openCheckouts(user.id)).toHaveLength(1);
});

test("a plan change whose email is refused keeps the old plan", async () => {
  const user = await applicant();
  await approveIt(user.id);
  outside.email = "rejected";
  await expect(toFamily(user.id)).rejects.toThrow("did not send");
  expect(await stored(user.id)).toEqual({ membershipStatus: "approved", approvedPlan: "general-membership" });
  expect((await subscriptionOf(user.id)).plan).toBe("general-membership");
});

test("the plan cannot be changed once the member has paid", async () => {
  const user = await applicant();
  await approveIt(user.id);
  const { stripeCustomerId } = await prisma.user.findUnique({ where: { id: user.id } });
  paidCustomers.add(stripeCustomerId);
  await expect(toFamily(user.id)).rejects.toThrow("already has a payment");
  await confirmEtransfer({ userId: user.id });
  await expect(toFamily(user.id)).rejects.toThrow("active membership");
});

// Staff can record an e-Transfer while the member still has /payment open.
for (const stripeCustomerId of [null, "cus_fake_etransfer"]) {
  test(`a paid member (${stripeCustomerId ? "with" : "without"} a Stripe customer) cannot start checkout, and Stripe is untouched`, async () => {
    const user = await applicant();
    await prisma.user.update({
      where: { id: user.id },
      data: { membershipStatus: "approved", approvedPlan: "general-membership", stripeCustomerId },
    });
    await prisma.subscription.create({
      data: { id: crypto.randomUUID(), referenceId: user.id, plan: "general-membership", status: "active" },
    });
    customerWrites.length = 0;

    await expect(checkout({ userId: user.id })).rejects.toThrow("already has an active subscription");
    expect(customerWrites).toEqual([]);
    expect((await prisma.user.findUnique({ where: { id: user.id } })).stripeCustomerId).toBe(stripeCustomerId);
  });
}

test("a decided application cannot be approved twice", async () => {
  const user = await applicant();
  await approveIt(user.id);
  await expect(approveIt(user.id)).rejects.toThrow("already been decided");
});

for (const [email, emailSent] of [["ok", true], ["rejected", false]] as const) {
  test(`rejection stands and reports emailSent=${emailSent}`, async () => {
    const user = await applicant();
    outside.email = email;
    expect(await reject({ userId: user.id })).toEqual({ emailSent });
    expect(await stored(user.id)).toEqual({ membershipStatus: "rejected", approvedPlan: null });
  });

  test(`e-Transfer activates the membership and reports emailSent=${emailSent}`, async () => {
    const user = await applicant();
    await prisma.user.update({
      where: { id: user.id },
      data: { membershipStatus: "approved", approvedPlan: "general-membership" },
    });
    outside.email = email;
    expect(await confirmEtransfer({ userId: user.id })).toEqual({ emailSent });
    const subscription = await prisma.subscription.findUnique({ where: { referenceId: user.id } });
    expect(subscription?.status).toBe("active");
  });
}
