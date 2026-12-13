// Serializable view shapes passed to client components. Dates are "YYYY-MM-DD".

export type Candidate = {
  id: string;
  name: string;
};

export type Event = {
  id: string;
  title: string;
  date: string;
  time: string; // 24h "HH:mm"
  location: string;
  description: string | null;
  category: "Culture" | "Community" | "Education";
  imageUrl: string | null;
};

export type Election = {
  id: string;
  title: string;
  location: string | null;
  description: string | null;
  category: "Executive" | "Committee" | "Referendum";
  votingDateStart: string;
  votingDateEnd: string;
  candidates: Candidate[]; // ballot order
};
