// newSubject.ts – The name of a new subject for material without a fitting one: Claude's suggestion,
// else its first topic, else «Allgemein». Used when adults' material is taken over by itself (ApproveJob)
// and when they try again on the Material page.
import type { Job } from "./material.ts";

export const newSubjectName = (job: Pick<Job, "suggestedSubject" | "topics">): string =>
  job.suggestedSubject?.trim() || job.topics?.[0]?.trim() || "Allgemein";
