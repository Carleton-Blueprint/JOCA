/**
 * Staff who can access /admin/applications, /admin/members, and see the
 * actionable-application counter.
 * The JOCA_ADMIN_EMAILS list (comma-separated) plus JOCA_APPROVALS_EMAIL, which
 * keeps access even when the list is set.
 */
function getJocaAdminEmails(): string[] {
  const fromList = process.env.JOCA_ADMIN_EMAILS?.split(",") ?? [];
  const fromApprovals = process.env.JOCA_APPROVALS_EMAIL
    ? [process.env.JOCA_APPROVALS_EMAIL]
    : [];

  return [...fromList, ...fromApprovals]
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isJocaAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const admins = getJocaAdminEmails();
  if (admins.length === 0) return false;
  return admins.includes(email.trim().toLowerCase());
}
