export const NEXT: Record<string, string[]> = {
  applied: ["shortlisted", "rejected"],
  shortlisted: ["offered", "rejected"],
  offered: ["placed", "rejected"],
  placed: [],
  rejected: [],
};
export const MOVE_LABEL: Record<string, string> = {
  shortlisted: "Shortlist",
  offered: "Make offer",
  placed: "Mark placed",
  rejected: "Reject",
};
export const STATUS_TONE = { applied: "slate", shortlisted: "amber", offered: "amber", placed: "green", rejected: "red" } as const;
export const STATUS_LABEL: Record<string, string> = {
  applied: "Applied",
  shortlisted: "Shortlisted",
  offered: "Offer made",
  placed: "Placed",
  rejected: "Not selected",
};
