export const LEAD_STATUSES = ["new", "contacted", "visit", "applied", "admitted", "rejected", "lost"] as const;

export const LEAD_STATUS_LABEL: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  visit: "Visit planned",
  applied: "Applied",
  admitted: "Admitted",
  rejected: "Rejected",
  lost: "Lost",
};

export const LEAD_STATUS_TONE = {
  new: "amber",
  contacted: "slate",
  visit: "slate",
  applied: "amber",
  admitted: "green",
  rejected: "red",
  lost: "red",
} as const;
