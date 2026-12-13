"use client";

import { ListLoadError } from "@/components/ListLoadError";

export default function EventsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ListLoadError
      title="Couldn't load events"
      description="Something went wrong while loading events. Please try again in a moment."
      reset={reset}
    />
  );
}
