/** Sits beside a form whose submit button the demo disables. */
export function DemoFormNotice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="note"
      className="rounded-md border bg-muted p-3 text-sm text-muted-foreground"
    >
      {children}
    </p>
  );
}
