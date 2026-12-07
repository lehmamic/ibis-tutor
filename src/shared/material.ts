// material.ts – Small helpers about material, for the engine room and the pages.

import type { MaterialContext, Subject, Topic } from "./types.ts";
import { canonicalTopic } from "./topics.ts";

// How the engine room saves a file of an upload: time and place in the upload in front, then "~". The name is
// cleaned before (only letters, digits, ".", "-", "_"), so "~" is never part of it and the kid's own name comes
// back exactly ("1733563200000-2~seite.jpg").
// stamp: the time and a random part, so two uploads in the same millisecond never share a file.
export const savedName = (stamp: string, index: number, name: string): string => `${stamp}-${index + 1}~${name}`;
// A file as the kid named it. Older uploads were saved as "<time>-<name>".
export const uploadedName = (file: string): string => (file.includes("~") ? file.slice(file.indexOf("~") + 1) : file.replace(/^\d{13}-/, "")) || file;

// What can be uploaded as material, and how many files at once (all of them are one material, read in one go).
export const MATERIAL_FILE = /\.(jpe?g|png|heic|pdf)$/i;
export const MATERIAL_ACCEPT = ".jpg,.jpeg,.png,.heic,.pdf"; // for <input type="file">
export const MAX_MATERIAL_FILES = 20;
// Size limits, checked by the pages before they read the files and again by the engine room. All files of one
// upload go in one message to the engine room: the total stays well below what Electron can send at once.
export const MAX_FILE_BYTES = 25_000_000;
export const MAX_UPLOAD_BYTES = 100_000_000;
export const TOO_BIG_FILE = "Eine Datei ist zu gross (höchstens 25 MB).";
export const TOO_BIG_UPLOAD = "Das sind zu viele Daten auf einmal (höchstens 100 MB). Lade weniger Dateien zusammen hoch.";

// Where material uploaded from a page goes: the subject of the route, if it is still there, and its topic
// (a merged one: the topic it went into), if that is still in the subject. The Material page uses it, so a
// stale link never sends a subject or topic that is gone (the engine room checks again). Files dropped on
// Ibis have no place: Ibis sorts them itself.
export function uploadPlace(subjects: Subject[], allTopics: Topic[], subjectId?: string, topicId?: string): { subject: Subject; topic?: Topic; context: MaterialContext } | null {
  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) return null;
  const found = canonicalTopic(allTopics, topicId);
  const topic = found?.subject === subject.id ? found : undefined;
  return { subject, ...(topic ? { topic } : {}), context: { subjectId: subject.id, ...(topic ? { topicId: topic.id } : {}) } };
}
