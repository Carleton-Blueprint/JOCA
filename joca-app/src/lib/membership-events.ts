/** Fired after staff change an application, so the header refetches its counts. */
export const MEMBERSHIP_CHANGED = "joca:membership-changed";

export function notifyMembershipChanged() {
  window.dispatchEvent(new Event(MEMBERSHIP_CHANGED));
}
