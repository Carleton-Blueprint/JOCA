import { Suspense } from "react";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { headers } from "next/headers";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { NotLoggedIn } from "@/components/NotLoggedIn";
import { EmailNotVerified } from "@/components/EmailNotVerified";
import { isEmailUnverified } from "@/lib/email-verification";
import Loading from "../../loading";
import { AwaitConfirmation } from "./AwaitConfirmation";

async function PaymentSuccessContent() {
  const authSession = await auth.api.getSession({ headers: await headers() });
  if (!authSession?.user) return <NotLoggedIn />;
  if (isEmailUnverified(authSession.user)) return <EmailNotVerified />;

  const { user } = authSession;

  const activeSubscription = await prisma.subscription.findFirst({
    where: { referenceId: user.id, status: "active" },
  });
  const paymentVerified = Boolean(activeSubscription);

  return (
    <div className="container mx-auto p-8 max-w-2xl">
      <Card>
        <CardHeader>
          <CardTitle
            className={paymentVerified ? "text-green-600" : "text-amber-600"}
          >
            {paymentVerified ? "Payment Successful!" : "Payment Pending"}
          </CardTitle>
          <CardDescription>
            {paymentVerified
              ? "Thank you for your membership payment"
              : "Your payment has yet to be confirmed"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {paymentVerified ? (
            <>
              <p className="text-sm text-green-600 font-medium">
                Payment verified! Your membership is now active.
              </p>
              <div className="flex gap-4">
                <Button asChild>
                  <Link href="/">Go to Home</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/elections">View Elections</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <AwaitConfirmation />
              <p className="text-xs text-muted-foreground">
                Left checkout without paying?{" "}
                <Link href="/payment" className="underline underline-offset-2">
                  Return to payment
                </Link>
              </p>
              <Button asChild>
                <Link href="/">Go to Home</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PaymentSuccessContent />
    </Suspense>
  );
}
