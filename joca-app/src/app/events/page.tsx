import { Suspense } from "react";
import { connection } from "next/server";
import { EventCards } from "./EventCards";
import { getEvents } from "@/lib/content";
import { EventsListFallback } from "./EventsListFallback";

async function EventsList() {
  await connection();
  const events = await getEvents();
  return <EventCards events={events} />;
}

// No auth check necessary - spec says anyone can view events
export default function EventsPage() {
  return (
    <main className="w-full h-full flex flex-col gap-6 p-8">
      <section className="flex flex-col gap-3 items-center text-center">
        <h1
          className="text-4xl sm:text-5xl font-bold"
          data-testid="events-shell-heading"
        >
          Events
        </h1>
        <p className="text-gray-500 max-w-2xl">
          Explore upcoming JOCA events. Search by name, location, or browse by
          category.
        </p>
      </section>
      <Suspense fallback={<EventsListFallback />}>
        <EventsList />
      </Suspense>
    </main>
  );
}
