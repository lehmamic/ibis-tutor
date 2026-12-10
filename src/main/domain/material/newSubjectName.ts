export const NEW_SUBJECT_FALLBACK = 'Allgemein';

export const newSubjectName = (job: { suggestedSubject?: string; topics?: string[] }): string =>
  job.suggestedSubject?.trim() || job.topics?.[0]?.trim() || NEW_SUBJECT_FALLBACK;
