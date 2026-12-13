"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { isDemoMode } from "@/lib/demo";
import { MEMBERSHIP_STATUS } from "@/lib/membership-plans";

const DEMO_EMAIL = "demo@example.com";
const DEMO_PLAN = "general-membership";
const DEMO_USER_ID = "demo-member";
const DEMO_ACCOUNT_ID = "demo-member-credential";
const DEMO_SUBSCRIPTION_ID = "demo-member-subscription";

/** Never shown to visitors; reproducible only by someone holding BETTER_AUTH_SECRET. */
function demoPassword(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set.");
  return createHmac("sha256", secret).update("joca-demo-member").digest("hex");
}

/**
 * Signs the visitor in as the shared demo member. Each call first converges
 * the account to an approved, paid member with no votes, so whatever an
 * earlier visitor changed (password, profile, votes, even deleting the
 * account) never blocks the next one. Every write is an upsert or a delete,
 * so concurrent calls land on the same state.
 */
export async function signInAsDemoMember(): Promise<void> {
  if (!isDemoMode()) throw new Error("Demo login is not available.");

  const password = demoPassword();
  const passwordHash = await (await auth.$context).password.hash(password);

  const profile = {
    firstName: "Demo",
    lastName: "Member",
    name: "Demo Member",
    phoneNumber: "000-000-0000",
    emailVerified: true,
    membershipStatus: MEMBERSHIP_STATUS.APPROVED,
    requestedPlan: DEMO_PLAN,
    approvedPlan: DEMO_PLAN,
    stripeCustomerId: null,
  };
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    create: { id: DEMO_USER_ID, email: DEMO_EMAIL, ...profile },
    update: profile,
    select: { id: true },
  });

  const credential = {
    accountId: user.id,
    providerId: "credential",
    userId: user.id,
    password: passwordHash,
  };
  // Active with no Stripe ids, like an e-Transfer member: no billing portal, nothing to cancel.
  const membership = {
    plan: DEMO_PLAN,
    status: "active",
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    stripeScheduleId: null,
    billingInterval: null,
    periodEnd: null,
    cancelAtPeriodEnd: false,
    cancelAt: null,
    canceledAt: null,
    endedAt: null,
  };
  await prisma.$transaction([
    // A visitor may have signed up as demo@example.com first; drop their credential so sign-in reads ours.
    prisma.account.deleteMany({
      where: { userId: user.id, id: { not: DEMO_ACCOUNT_ID } },
    }),
    prisma.account.upsert({
      where: { id: DEMO_ACCOUNT_ID },
      create: { id: DEMO_ACCOUNT_ID, ...credential },
      update: credential,
    }),
    prisma.subscription.upsert({
      where: { referenceId: user.id },
      create: { id: DEMO_SUBSCRIPTION_ID, referenceId: user.id, ...membership },
      update: membership,
    }),
    prisma.vote.deleteMany({ where: { userId: user.id } }),
  ]);

  // Sets the session cookie through the nextCookies plugin.
  await auth.api.signInEmail({
    body: { email: DEMO_EMAIL, password },
    headers: await headers(),
  });
}
