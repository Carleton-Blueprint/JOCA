import { useState } from "react";
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { stripeClient } from "@better-auth/stripe/client";
import type { auth } from "@/lib/auth";

const client = createAuthClient({
  // Unset, Better Auth uses the origin of the page, which is right for this app.
  baseURL: process.env.NEXT_PUBLIC_BETTER_AUTH_URL,
  plugins: [
    inferAdditionalFields<typeof auth>(),
    stripeClient({
      subscription: true, //if you want to enable subscription management
    }),
  ],
});

export const {
  signIn,
  signUp,
  signOut,
  sendVerificationEmail,
  verifyEmail,
  updateUser,
  changePassword,
  deleteUser,
  subscription,
} = client;

// Returns isPending: true only on the initial load, not on background re-fetches.
// Prevents loader flickers when the session re-validates on window focus.
export function useSessionReady() {
  const session = client.useSession();
  const [initialized, setInitialized] = useState(!session.isPending);
  if (!initialized && !session.isPending) setInitialized(true);
  return { ...session, isPending: !initialized && session.isPending };
}
