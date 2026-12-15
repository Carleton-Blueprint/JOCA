"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const CHECK_EVERY_MS = 2000;
const CHECKS = 15;

/**
 * Stripe can send the member back before its webhook lands, so re-render the page
 * for a while. It stops rendering this once the subscription is active.
 */
export function AwaitConfirmation() {
  const router = useRouter();
  const [checksLeft, setChecksLeft] = useState(CHECKS);

  useEffect(() => {
    if (checksLeft === 0) return;
    const timer = setTimeout(() => {
      router.refresh();
      setChecksLeft((left) => left - 1);
    }, CHECK_EVERY_MS);
    return () => clearTimeout(timer);
  }, [checksLeft, router]);

  return (
    <p className="text-sm text-muted-foreground" role="status">
      {checksLeft > 0
        ? "Confirming your payment. This page updates on its own."
        : "We could not confirm your payment yet. If you paid, do not pay again. Reload this page in a few minutes, or contact support."}
    </p>
  );
}
