import { cacheLife } from "next/cache";
import prisma from "@/lib/prisma";
import type { Election, Event } from "@/lib/types";

// @db.Date columns come back as UTC midnight, so the UTC calendar day is the stored day.
const toDateString = (date: Date) => date.toISOString().slice(0, 10);

const electionSelect = {
  id: true,
  title: true,
  location: true,
  description: true,
  category: true,
  votingDateStart: true,
  votingDateEnd: true,
  candidates: {
    select: { id: true, name: true },
    orderBy: { position: "asc" },
  },
} as const;

type ElectionRow = {
  votingDateStart: Date;
  votingDateEnd: Date;
} & Omit<Election, "votingDateStart" | "votingDateEnd">;

const toElection = ({
  votingDateStart,
  votingDateEnd,
  ...rest
}: ElectionRow): Election => ({
  ...rest,
  votingDateStart: toDateString(votingDateStart),
  votingDateEnd: toDateString(votingDateEnd),
});

export async function getEvents(): Promise<Event[]> {
  "use cache";
  cacheLife("hours");
  const rows = await prisma.event.findMany({
    select: {
      id: true,
      title: true,
      date: true,
      time: true,
      location: true,
      description: true,
      category: true,
      imageUrl: true,
    },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
  return rows.map(({ date, ...rest }) => ({
    ...rest,
    date: toDateString(date),
  }));
}

export async function getElections(): Promise<Election[]> {
  "use cache";
  cacheLife("hours");
  const rows = await prisma.election.findMany({
    select: electionSelect,
    orderBy: [{ votingDateStart: "asc" }, { title: "asc" }],
  });
  return rows.map(toElection);
}

/** Uncached: the vote action needs the current window and ballot. */
export async function getElection(id: string): Promise<Election | null> {
  const row = await prisma.election.findUnique({
    where: { id },
    select: electionSelect,
  });
  return row && toElection(row);
}

export async function getVotedElectionIds(
  electionIds: string[],
  userId: string,
): Promise<string[]> {
  if (electionIds.length === 0) return [];

  const votes = await prisma.vote.findMany({
    where: {
      userId,
      electionId: { in: electionIds },
    },
    select: { electionId: true },
  });

  return votes.map((vote) => vote.electionId);
}
