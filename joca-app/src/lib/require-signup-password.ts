import { APIError } from "better-auth/api";
import { verifyPassword } from "better-auth/crypto";
import prisma from "@/lib/prisma";
import { VERIFICATION_PASSWORD_HEADER } from "@/lib/auth-constants";

/**
 * A verification link names only an email address, and someone else may have
 * signed up with it. So the person opening the link also has to know the
 * account's password. A link opened without one goes to the page that asks.
 */
export async function requireSignupPassword(
  userId: string,
  request: Request | undefined,
) {
  const sent = request?.headers.get(VERIFICATION_PASSWORD_HEADER);
  if (request && !sent) {
    throw new APIError("FOUND", undefined, {
      location: `/email-verification/confirm${new URL(request.url).search}`,
    });
  }

  const account = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { password: true },
  });
  const matches =
    sent &&
    account?.password &&
    (await verifyPassword({
      hash: account.password,
      password: decodeURIComponent(sent),
    }));

  // Mark this exact row now. Better Auth's own update goes by email, so a sign-up
  // landing in between would get its new row verified. A verified row is never replaced.
  const marked =
    matches &&
    (await prisma.user.updateMany({
      where: { id: userId },
      data: { emailVerified: true },
    }));

  if (!marked || marked.count === 0) {
    throw new APIError("UNAUTHORIZED", {
      code: "INVALID_PASSWORD",
      message: "That password doesn't match this sign-up.",
    });
  }
}
