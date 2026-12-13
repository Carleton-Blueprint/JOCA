"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EventCard } from "./EventCard";
import type { Event } from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { useSavedEvents } from "./useSavedEvents";

const filters = ["All", "Culture", "Community", "Education", "Saved"] as const;
type Filter = (typeof filters)[number];

export const EventCards = ({ events }: { events: Event[] }) => {
  const [query, setQuery] = React.useState("");
  const [activeFilter, setActiveFilter] = React.useState<Filter>("All");
  const { savedIds, toggleSaved } = useSavedEvents();

  const filteredEvents = React.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return events.filter((event) => {
      const matchesFilter =
        activeFilter === "All" ||
        (activeFilter === "Saved"
          ? savedIds.has(event.id)
          : event.category === activeFilter);
      const matchesQuery =
        normalizedQuery.length === 0 ||
        event.title?.toLowerCase().includes(normalizedQuery) ||
        event.location?.toLowerCase().includes(normalizedQuery) ||
        event.description?.toLowerCase().includes(normalizedQuery);
      return matchesFilter && matchesQuery;
    });
  }, [query, activeFilter, savedIds, events]);

  const nothingSaved =
    activeFilter === "Saved" && !events.some((event) => savedIds.has(event.id));

  return (
    <>
      <section className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-center">
          <Input
            placeholder="Search events..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="sm:max-w-md"
            aria-label="Search events"
          />
          <div className="flex gap-2 flex-wrap justify-center items-center">
            {filters.map((filter) => (
              <Button
                key={filter}
                variant={activeFilter === filter ? "default" : "outline"}
                onClick={() => setActiveFilter(filter)}
                aria-pressed={activeFilter === filter}
              >
                {filter}
              </Button>
            ))}
          </div>
        </div>
      </section>

      <section
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 min-h-64"
        data-testid="events-content"
      >
        {filteredEvents.length === 0 ? (
          <EmptyState
            title={nothingSaved ? "No saved events" : "No events found"}
            description={
              nothingSaved
                ? "Choose Save on an event to keep it here"
                : "Try adjusting your search or browse by category"
            }
          />
        ) : (
          filteredEvents.map((event: Event) => (
            <EventCard
              event={event}
              key={event.id}
              isSaved={savedIds.has(event.id)}
              onToggleSaved={() => toggleSaved(event.id)}
            />
          ))
        )}
      </section>
    </>
  );
};
