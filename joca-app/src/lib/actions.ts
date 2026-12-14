"use server";

import { Prisma } from "../../prisma/generated/prisma/client";
import prisma from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { getElection } from "@/lib/content";
import { isWithinVotingWindow } from "@/lib/utils";

// Refusals are returned, not thrown: a production build hides the message of
// anything a server action throws.
export async function voteForCandidate(
  candidateId: string,
  electionId: string,
): Promise<{ voteCount: number } | { error: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return { error: "You must be logged in to vote." };

  const activeSubscription = await prisma.subscription.findFirst({
    where: { referenceId: session.user.id, status: "active" },
  });
  if (!activeSubscription)
    return { error: "An active membership is required to vote." };

  const election = await getElection(electionId);
  if (!election) return { error: "Election not found." };

  if (!isWithinVotingWindow(election.votingDateStart, election.votingDateEnd)) {
    return { error: "Voting is closed for this election." };
  }

  if (!election.candidates.some((c) => c.id === candidateId)) {
    return { error: "Selected candidate is not part of this election." };
  }

  const userId = session.user.id;

  // Single atomic DB write. Unique(userId, electionId) prevents double-votes
  // and races; the (candidateId, electionId) foreign key keeps the ballot honest.
  try {
    await prisma.vote.create({
      data: {
        userId,
        electionId,
        candidateId,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        return { error: "You have already voted in this election." };
      }
      // Foreign key: the candidate or election was removed after the checks above.
      if (error.code === "P2003") {
        return {
          error: "This election changed. Please reload and vote again.",
        };
      }
    }
    throw error;
  }

  const voteCount = await prisma.vote.count({
    where: { electionId, candidateId },
  });

  return { voteCount };
}
