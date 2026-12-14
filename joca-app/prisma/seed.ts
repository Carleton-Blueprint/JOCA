/*
 * Sample events and elections for the demo. Rerunnable: every row has a fixed
 * id and is upserted, so running it again converges to this file's content.
 * The exception is a removed candidate who has votes: it stays, with a warning.
 * Edit this file and rerun `bunx prisma db seed` to change site content.
 */
import prisma from "../src/lib/prisma";

const SAMPLE_NOTE = "Sample content for the demo site.";

const events = [
  {
    id: "sample-event-film-night-2027",
    title: "Black History Month Film Night",
    date: "2027-02-20",
    time: "18:30",
    location: "Ottawa Public Library, Main Branch",
    category: "Education",
    imageUrl: "/joca1.jpg",
    description: `A screening of a documentary on Jamaican Canadian history, followed by a moderated community discussion. ${SAMPLE_NOTE}`,
  },
  {
    id: "sample-event-scholarship-2027",
    title: "Youth Scholarship Info Session",
    date: "2027-04-17",
    time: "10:00",
    location: "Carleton University, Ottawa",
    category: "Education",
    imageUrl: "/joca2.jpg",
    description: `High school students and parents learn how to apply for the association's annual scholarships, with tips from past recipients. ${SAMPLE_NOTE}`,
  },
  {
    id: "sample-event-family-picnic-2027",
    title: "Summer Family Picnic",
    date: "2027-06-12",
    time: "11:00",
    location: "Andrew Haydon Park, Ottawa",
    category: "Community",
    imageUrl: "/joca3.jpg",
    description: `Food, music, games for the kids, and a chance to meet neighbours. Bring a blanket and a dish to share. ${SAMPLE_NOTE}`,
  },
  {
    id: "sample-event-independence-day-2027",
    title: "Jamaica Independence Day Celebration",
    date: "2027-08-07",
    time: "12:00",
    location: "Lansdowne Park, Ottawa",
    category: "Culture",
    imageUrl: "/joca4.jpg",
    description: `An afternoon of reggae, dance performances, and Jamaican food vendors to mark Independence Day. ${SAMPLE_NOTE}`,
  },
  {
    id: "sample-event-cooking-class-2027",
    title: "Heritage Cooking Class: Jerk Chicken and Festival",
    date: "2027-10-16",
    time: "14:00",
    location: "Hintonburg Community Centre, Ottawa",
    category: "Culture",
    imageUrl: "/joca5.jpg",
    description: `Hands-on class with community cooks. Learn a jerk marinade and how to fry festival. Space is limited. ${SAMPLE_NOTE}`,
  },
  {
    id: "sample-event-christmas-social-2027",
    title: "Christmas Dinner and Social",
    date: "2027-12-11",
    time: "17:00",
    location: "Nepean Sportsplex, Ottawa",
    category: "Community",
    imageUrl: "/joca6.jpg",
    description: `Our year-end dinner with sorrel, black cake, and a raffle for local charities. ${SAMPLE_NOTE}`,
  },
] as const;

const OPEN_FROM = "2026-01-01";
const OPEN_UNTIL = "2030-12-31";

const elections = [
  {
    id: "sample-election-president",
    title: "Executive Board: President",
    location: "Annual General Meeting, Ottawa",
    category: "Executive",
    votingDateStart: OPEN_FROM,
    votingDateEnd: OPEN_UNTIL,
    description: `Elect the association's president for a two-year term. ${SAMPLE_NOTE} Candidate names are fictional.`,
    candidates: [
      { id: "sample-candidate-president-1", name: "Avery Sampleton" },
      { id: "sample-candidate-president-2", name: "Jordan Placeholder" },
      { id: "sample-candidate-president-3", name: "Morgan Testwell" },
    ],
  },
  {
    id: "sample-election-youth-chair",
    title: "Youth Committee Chair",
    location: "Online",
    category: "Committee",
    votingDateStart: OPEN_FROM,
    votingDateEnd: OPEN_UNTIL,
    description: `Choose who leads the youth committee's mentorship and scholarship programs. ${SAMPLE_NOTE} Candidate names are fictional.`,
    candidates: [
      { id: "sample-candidate-youth-1", name: "Casey Example" },
      { id: "sample-candidate-youth-2", name: "Riley Demoson" },
    ],
  },
  {
    id: "sample-election-bylaw-referendum",
    title: "Referendum: Two-Year Board Terms",
    location: "Online",
    category: "Referendum",
    votingDateStart: OPEN_FROM,
    votingDateEnd: OPEN_UNTIL,
    description: `Should board terms change from one year to two years? ${SAMPLE_NOTE}`,
    candidates: [
      { id: "sample-candidate-referendum-yes", name: "Yes, adopt two-year terms" },
      { id: "sample-candidate-referendum-no", name: "No, keep one-year terms" },
    ],
  },
] as const;

async function main() {
  for (const { id, date, ...fields } of events) {
    const data = { ...fields, date: new Date(date) };
    await prisma.event.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
  }

  for (const { id, candidates, votingDateStart, votingDateEnd, ...fields } of elections) {
    const data = {
      ...fields,
      votingDateStart: new Date(votingDateStart),
      votingDateEnd: new Date(votingDateEnd),
    };
    await prisma.election.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
    // Drop candidates removed from this file, but only those nobody voted for:
    // deleting a candidate cascades to every ballot cast for them.
    const removed = { electionId: id, id: { notIn: candidates.map((c) => c.id) } };
    await prisma.candidate.deleteMany({
      where: { ...removed, votes: { none: {} } },
    });
    const kept = await prisma.candidate.findMany({
      where: removed,
      select: { id: true, name: true, _count: { select: { votes: true } } },
    });
    for (const candidate of kept) {
      console.warn(
        `Kept "${candidate.name}" (${candidate.id}) on the ballot for "${fields.title}": removing them would delete ${candidate._count.votes} vote(s).`,
      );
    }
    for (const [position, candidate] of candidates.entries()) {
      await prisma.candidate.upsert({
        where: { id: candidate.id },
        create: { ...candidate, electionId: id, position },
        update: { name: candidate.name, position },
      });
    }
  }
}

main()
  .then(() =>
    console.log(
      `Seeded ${events.length} events and ${elections.length} elections.`,
    ),
  )
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
