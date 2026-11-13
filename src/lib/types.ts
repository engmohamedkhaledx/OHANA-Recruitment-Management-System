export type ApplicantStatus =
  | "new" | "under_review" | "shortlisted" | "interview_scheduled"
  | "interview_completed" | "accepted" | "rejected" | "on_hold";
export const STATUS_LABELS: Record<ApplicantStatus,string> = {
  new:"New application", under_review:"Under review", shortlisted:"Shortlisted",
  interview_scheduled:"Interview scheduled", interview_completed:"Interview completed",
  accepted:"Accepted", rejected:"Rejected", on_hold:"On hold"
};
export type DepartmentDecision = "pending" | "accepted" | "rejected";
export const DEPARTMENT_DECISION_LABELS: Record<DepartmentDecision, string> = {
  pending: "Pending decision",
  accepted: "Accepted",
  rejected: "Rejected",
};
export type AppRole = "super_admin" | "president" | "vice_president" | "hr" | "department_head" | "interviewer";
