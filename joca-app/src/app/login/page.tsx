import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Loading from "../loading";
import { isDemoMode } from "@/lib/demo";
import { safeRedirectPath } from "@/lib/safe-redirect";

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
