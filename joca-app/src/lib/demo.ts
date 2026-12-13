/** The one switch for the public demo: banner, "Try the demo" button, and its server action. */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}
