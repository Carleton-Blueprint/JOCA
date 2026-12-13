import { betterAuth } from "better-auth";
import { stripe } from "@better-auth/stripe";
import Stripe from "stripe";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { EmailVerificationTemplate } from "@/components/EmailVerificationTemplate";
import prisma from "@/lib/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { SESSION_FRESH_AGE_SECONDS } from "@/lib/auth-constants";
import { EMAIL_FROM, resend } from "@/lib/resend";
import { notifyJocaOfMembershipApplication } from "@/lib/membership-notify";
import { MEMBERSHIP_STATUS } from "@/lib/membership-plans";
import { isEmailVerificationSkipped } from "@/lib/email-verification";
import { isDemoMode } from "@/lib/demo";
import { cleanupUserExternalData } from "@/lib/delete-user-account";
import { recoverEtransferAfterStripeCheckout } from "@/lib/membership-checkout";

const stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY!);

const isDev = process.env.NODE_ENV === "development";

if (!isDev && !process.env.STRIPE_WEBHOOK_SECRET) {
  throw new Error("STRIPE_WEBHOOK_SECRET environment variable is not set.");
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET!,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  user: {
    additionalFields: {
      phoneNumber: {
        type: "string",
        required: true,
      },
      firstName: {
        type: "string",
        required: true,
      },
      lastName: {
        type: "string",
        required: true,
      },
      requestedPlan: {
        type: "string",
        required: true,
      },
      approvedPlan: {
        type: "string",
        required: false,
      },
      membershipStatus: {
        type: "string",
        required: false,
        defaultValue: MEMBERSHIP_STATUS.PENDING_APPROVAL,
        input: false,
      },
    },
    deleteUser: {
      enabled: true,
      beforeDelete: async (user: { id: string; email: string }) => {
        await cleanupUserExternalData(user);
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // When verification is skipped, notify JOCA immediately (afterEmailVerification will not run).
          if (isEmailVerificationSkipped()) {
            await notifyJocaOfMembershipApplication(user.id);
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // JOCA membership checkout is staff-gated via createMembershipCheckoutUrl.
      // Block Better Auth's open /subscription/upgrade so pending/rejected users
      // cannot self-serve Stripe Checkout for any configured plan.
      if (ctx.path === "/subscription/upgrade") {
        throw new APIError("FORBIDDEN", {
          message:
            "Membership checkout requires staff approval. Use the payment page after your application is approved.",
        });
      }

      // The public demo takes no personal details. Its forms disable their buttons;
      // this refuses the same requests when they are sent directly.
      if (
        isDemoMode() &&
        (ctx.path === "/sign-up/email" ||
          ctx.path === "/update-user" ||
          ctx.path === "/delete-user")
      ) {
        throw new APIError("FORBIDDEN", {
          message: "This is turned off in the demo.",
        });
      }

      if (ctx.path === "/sign-up/email") {
        const body = ctx.body as { email?: string } | undefined;
        const email = body?.email;
        if (email) {
          // If a previous unverified signup exists for this email, remove it
          // so the real owner can always sign up. Verified accounts are left
          // untouched so "email already in use" still fires for them.
          const existing = await prisma.user.findUnique({
            where: { email },
            select: { id: true, emailVerified: true },
          });
          if (existing && !existing.emailVerified) {
            await prisma.user
              .delete({ where: { id: existing.id } })
              .catch((error) => {
                if (error.code !== "P2025") {
                  // Prisma P2025 - record not found (shallow this error)
                  console.error(
                    "Error deleting existing unverified signup: ",
                    error,
                  );
                  throw error;
                }
                // Record already deleted by concurrent request - safe to proceed
              });
          }
        }
      }
    }),
  },
  session: {
    expiresIn: 36000,
    // Sensitive ops (e.g. password change / account deletion without password)
    // require a session created within this window.
    freshAge: SESSION_FRESH_AGE_SECONDS,
    cookieCache: {
      enabled: true,
      maxAge: 60,
      strategy: "compact",
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification:
      process.env.NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION !== "true",
  },
  emailVerification: {
    sendVerificationEmail: async ({
      user,
      url,
    }: {
      user: { email: string; name: string };
      url: string;
    }) => {
      if (!resend) {
        throw new Error(
          "Resend client not configured. Email verification is disabled.",
        );
      }
      // Resend reports a refused email in the result; it does not throw.
      // Better Auth passes this on to the resend button and only logs it on sign-up and sign-in.
      const { error } = await resend.emails.send({
        from: EMAIL_FROM,
        to: user.email,
        subject: "Verify your email",
        react: EmailVerificationTemplate({
          username: user.name,
          url,
        }),
      });
      if (error) {
        throw new Error(`Failed to send verification email: ${error.message}`);
      }
    },
    sendOnSignUp: process.env.NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION !== "true",
    sendOnSignIn: process.env.NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION !== "true",
    autoSignInAfterVerification: true,
    expiresIn: 3600,
    afterEmailVerification: async (user: { id: string }) => {
      await notifyJocaOfMembershipApplication(user.id);
    },
  },
  rateLimit: {
    enabled: true,
    max: 100,
    window: 60,
  },
  plugins: [
    stripe({
      stripeClient,
      stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
      // createCustomerOnSignUp stays unset: it creates a second Stripe customer at checkout.
      subscription: {
        enabled: true,
        // Defense in depth; JOCA also blocks /subscription/upgrade in hooks.before.
        requireEmailVerification: !isEmailVerificationSkipped(),
        plans: [
          {
            name: "senior-membership",
            lookupKey: "senior-membership",
          },
          {
            name: "general-membership",
            lookupKey: "general-membership",
          },
          {
            name: "family-membership",
            lookupKey: "family-membership",
          },
          {
            name: "student-associate-membership",
            lookupKey: "student-associate-membership",
          },
        ],
        onSubscriptionComplete: async ({
          subscription,
          stripeSubscription,
        }) => {
          if (!subscription?.referenceId || !stripeSubscription?.id) return;
          await recoverEtransferAfterStripeCheckout({
            referenceId: subscription.referenceId,
            stripeSubscriptionId: stripeSubscription.id,
            stripeCustomerId:
              subscription.stripeCustomerId ??
              (typeof stripeSubscription.customer === "string"
                ? stripeSubscription.customer
                : stripeSubscription.customer?.id),
          });
        },
      },
    }),
    // Must stay last: applies Set-Cookie from server-side auth.api calls (demo login).
    nextCookies(),
  ],
  trustedOrigins: [process.env.BETTER_AUTH_URL || "http://localhost:3000"],
});
