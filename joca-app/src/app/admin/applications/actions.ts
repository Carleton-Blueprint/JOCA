"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { isJocaAdminEmail } from "@/lib/joca-admin";
import {
  approveMembershipApplication,
  changeApprovedPlan,
  confirmEtransferPayment,
  rejectMembershipApplication,
  reopenMembershipApplication,
} from "@/lib/membership-checkout";
import { isMembershipPlanId } from "@/lib/membership-plans";

type AdminActionResult =
  | { ok: true; message: string; emailFailed?: boolean }
  | { ok: false; message: string };

async function requireAdmin(): Promise<
  { ok: true } | { ok: false; message: string }
> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return { ok: false, message: "You must be signed in." };
  }
  if (!isJocaAdminEmail(session.user.email)) {
    return { ok: false, message: "You are not authorized to manage applications." };
  }
  return { ok: true };
}

export async function adminApproveApplicationAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const userId = String(formData.get("userId") ?? "");
  const planId = String(formData.get("planId") ?? "");

  if (!userId) return { ok: false, message: "Missing applicant id." };
  if (!isMembershipPlanId(planId)) {
    return { ok: false, message: "Please select a valid membership plan." };
  }

  try {
    const { emailSent } = await approveMembershipApplication({ userId, planId });
    revalidatePath("/admin/applications");
    return {
      ok: true,
      emailFailed: !emailSent,
      message: emailSent
        ? "Application approved. Payment options have been emailed to the member."
        : "Application approved, but no email was sent. Tell the member to sign in and pay from the Payment page.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Failed to approve application.",
    };
  }
}

export async function adminRejectApplicationAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return { ok: false, message: "Missing applicant id." };

  try {
    const { emailSent } = await rejectMembershipApplication({ userId });
    revalidatePath("/admin/applications");
    return {
      ok: true,
      emailFailed: !emailSent,
      message: emailSent
        ? "Application rejected. The member has been notified."
        : "Application rejected, but the email did not send. Tell the member directly.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Failed to reject application.",
    };
  }
}

export async function adminChangePlanAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const userId = String(formData.get("userId") ?? "");
  const planId = String(formData.get("planId") ?? "");

  if (!userId) return { ok: false, message: "Missing applicant id." };
  if (!isMembershipPlanId(planId)) {
    return { ok: false, message: "Please select a valid membership plan." };
  }

  try {
    const { emailSent } = await changeApprovedPlan({ userId, planId });
    revalidatePath("/admin/applications");
    return {
      ok: true,
      emailFailed: !emailSent,
      message: emailSent
        ? "Plan changed and new payment options have been emailed to the member."
        : "Plan changed, but no email was sent. Tell the member to sign in and pay from the Payment page.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Failed to change the plan.",
    };
  }
}

export async function adminReopenApplicationAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return { ok: false, message: "Missing applicant id." };

  try {
    await reopenMembershipApplication({ userId });
    revalidatePath("/admin/applications");
    return {
      ok: true,
      message: "Application reopened. It is awaiting review again.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error ? error.message : "Failed to reopen application.",
    };
  }
}

export async function adminConfirmEtransferAction(
  formData: FormData,
): Promise<AdminActionResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return { ok: false, message: "Missing applicant id." };

  try {
    const { emailSent } = await confirmEtransferPayment({ userId });
    revalidatePath("/admin/applications");
    return {
      ok: true,
      emailFailed: !emailSent,
      message: emailSent
        ? "Interac e-Transfer confirmed. Membership is active."
        : "Interac e-Transfer confirmed and membership is active, but the email did not send. Tell the member directly.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to confirm e-Transfer payment.",
    };
  }
}
