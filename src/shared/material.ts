// material.ts – Small helpers about material, for the engine room and the pages.

import type { MaterialContext, Subject, Topic } from "./types.ts";
import { canonicalTopic } from "./topics.ts";

// A file as the kid named it, without the time and number the engine room puts in front when saving it
// ("1733563200000-2-seite.jpg" → "seite.jpg"; older uploads have only the time).
export const uploadedName = (file: string): string => file.replace(/^\d+-(\d+-)?/, "") || file;

// What can be uploaded as material, and how many files at once (all of them are one material, read in one go).
export const MATERIAL_FILE = /\.(jpe?g|png|heic|pdf)$/i;
export const MATERIAL_ACCEPT = ".jpg,.jpeg,.png,.heic,.pdf"; // for <input type="file">
export const MAX_MATERIAL_FILES = 20;

// Where material uploaded from a page goes: the subject of the route, if it is still there, and its topic
// (a merged one: the topic it went into), if that is still in the subject. The Material page and the Ibis
// panel both use it, so a stale link never sends a subject or topic that is gone (the engine room checks again).
export function uploadPlace(subjects: Subject[], allTopics: Topic[], subjectId?: string, topicId?: string): { subject: Subject; topic?: Topic; context: MaterialContext } | null {
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) return null;
  const found = canonicalTopic(allTopics, topicId);
  const topic = found?.subject === subject.id ? found : undefined;
  return { subject, ...(topic ? { topic } : {}), context: { subjectId: subject.id, ...(topic ? { topicId: topic.id } : {}) } };
}
