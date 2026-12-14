import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo";
import { safeRedirectPath } from "@/lib/safe-redirect";
import Loading from "../../loading";
import { ConfirmPassword } from "./ConfirmPassword";

type Props = {
  searchParams: Promise<{ token?: string; callbackURL?: string }>;
};

async function ConfirmGate({ searchParams }: Props) {
  const { token, callbackURL } = await searchParams;
  if (isDemoMode() || typeof token !== "string") redirect("/login");

  return (
    <ConfirmPassword
      token={token}
      continueTo={safeRedirectPath(callbackURL) ?? "/pending"}
    />
  );
}

export default function ConfirmEmailPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <ConfirmGate searchParams={searchParams} />
    </Suspense>
  );
}
