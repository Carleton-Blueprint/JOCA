import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Loading from "../loading";
import { isDemoMode } from "@/lib/demo";

/** Only same-origin relative paths (blocks open redirects). */
function safeRedirectPath(value: unknown): string | null {
  // A repeated ?redirect= arrives as an array.
  if (typeof value !== "string" || !value.startsWith("/")) return null;

  // Resolve it the way a browser will: "\" counts as "/", tabs and newlines are
  // dropped, and dot segments collapse, which can leave a leading "//".
  const base = "https://placeholder.invalid";
  if (!URL.canParse(value, base)) return null;
  const url = new URL(value, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return null;

  return url.pathname + url.search + url.hash;
}

async function LoginGate({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const { redirect: redirectParam } = await searchParams;
  const afterLogin = safeRedirectPath(redirectParam) ?? "/";

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session?.user) redirect(afterLogin);

  return <LoginForm redirectTo={afterLogin} demoMode={isDemoMode()} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}
