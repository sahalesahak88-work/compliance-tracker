// Display labels for renewal stages. Plain data (no node:sqlite
// import) so client components and the digest email can share it.
export const RENEWAL_STAGE_LABELS: Record<string, string> = {
  preparing: "Preparing documents",
  submitted: "Submitted",
  paid: "Fees paid",
  approved: "Approved",
  completed: "Completed",
  cancelled: "Cancelled",
};
