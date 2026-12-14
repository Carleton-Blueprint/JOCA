import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { isJocaAdminEmail } from "@/lib/joca-admin";
import { MEMBERSHIP_STATUS } from "@/lib/membership-plans";
import { getEtransferInstructions } from "@/lib/membership-etransfer";
import { ApplicationCard } from "./ApplicationCard";
import { ApplicationsListFallback } from "./ApplicationsListFallback";

async function ApplicationsList() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/login");
  if (!isJocaAdminEmail(session.user.email)) redirect("/");

  const users = await prisma.user.findMany({
    where: {
      emailVerified: true,
      OR: [
        { membershipStatus: MEMBERSHIP_STATUS.PENDING_APPROVAL },
        { membershipStatus: MEMBERSHIP_STATUS.APPROVED },
        { membershipStatus: MEMBERSHIP_STATUS.REJECTED },
      ],
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phoneNumber: true,
      requestedPlan: true,
      approvedPlan: true,
      membershipStatus: true,
      createdAt: true,
    },
  });

  const activeSubs = await prisma.subscription.findMany({
    where: {
      referenceId: { in: users.map((u) => u.id) },
      status: "active",
    },
    select: { referenceId: true },
  });
  const activeUserIds = new Set(activeSubs.map((s) => s.referenceId));

  const cards = users
    .map((user) => ({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      requestedPlan: user.requestedPlan,
      approvedPlan: user.approvedPlan,
      membershipStatus: user.membershipStatus,
      createdAtLabel: formatDateTime(user.createdAt),
      hasActiveSubscription: activeUserIds.has(user.id),
    }));

  const applicants = cards.filter(
    (user) =>
      user.membershipStatus === MEMBERSHIP_STATUS.PENDING_APPROVAL ||
      (user.membershipStatus === MEMBERSHIP_STATUS.APPROVED &&
        !user.hasActiveSubscription),
  );
  // Listed apart so a mistaken rejection can be reopened.
  const rejected = cards.filter(
    (user) => user.membershipStatus === MEMBERSHIP_STATUS.REJECTED,
  );

  const pendingCount = applicants.filter(
    (a) => a.membershipStatus === MEMBERSHIP_STATUS.PENDING_APPROVAL,
  ).length;
  const awaitingPaymentCount = applicants.filter(
    (a) => a.membershipStatus === MEMBERSHIP_STATUS.APPROVED,
  ).length;

  const etransferEnabled = Boolean(getEtransferInstructions());

  return (
    <div
      className={
        applicants.length === 1
          ? "container mx-auto max-w-lg space-y-8 px-8 pb-8"
          : "container mx-auto max-w-5xl space-y-8 px-8 pb-8"
      }
    >
      <p className="text-sm text-muted-foreground">
        {pendingCount} awaiting review
        {awaitingPaymentCount > 0
          ? ` · ${awaitingPaymentCount} awaiting payment`
          : ""}
      </p>

      {applicants.length === 0 ? (
        <p className="text-muted-foreground">
          No applications need attention right now.
        </p>
      ) : (
        <div
          className={
            applicants.length === 1 ? undefined : "grid gap-6 md:grid-cols-2"
          }
        >
          {applicants.map((applicant) => (
            <ApplicationCard
              key={applicant.id}
              applicant={applicant}
              etransferEnabled={etransferEnabled}
            />
          ))}
        </div>
      )}

      {rejected.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Rejected</h2>
          <div className="grid gap-6 md:grid-cols-2">
            {rejected.map((applicant) => (
              <ApplicationCard
                key={applicant.id}
                applicant={applicant}
                etransferEnabled={etransferEnabled}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function AdminApplicationsPage() {
  return (
    <main className="w-full flex flex-col gap-6">
      <header className="container mx-auto max-w-5xl space-y-2 px-8 pt-8">
        <h1 className="text-3xl font-bold">Membership applications</h1>
        <p className="text-muted-foreground">
          Review pending signups and confirm Interac e-Transfer payments.
        </p>
        <p className="text-sm text-muted-foreground">
          <Link
            href="/admin/members"
            className="underline underline-offset-2"
          >
            Manage members
          </Link>
        </p>
      </header>
      <Suspense fallback={<ApplicationsListFallback />}>
        <ApplicationsList />
      </Suspense>
    </main>
  );
}
