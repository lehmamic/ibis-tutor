// practiceResult.ts – Saving a finished practice, the same way for both kinds: practising by itself
// (Practice page) and practising with Ibis (ibis/practice.ts).
//
// The session gets its own file, the profile its stars (profile lock), and under the content lock the
// flashcard boxes of the words and the level of the subject change. Each read fresh: the page never
// sends a whole file, so nothing Ibis or a job changed meanwhile is lost.

import { locked, practiceLock, readKidFile, recordSession, writeKidFile } from "./storage.ts";
import { setLevelNow } from "./subjects.ts";
import { today } from "../shared/dates.ts";
import { updateCard } from "../shared/progress.ts";
import type { Profile, Session } from "../shared/types.ts";

export async function recordPractice(kidId: string, session: Session, level?: number): Promise<Profile> {
  const profile = await recordSession(kidId, session);
  const words = session.tasks.filter((t) => t.wordId);
  if (words.length || level !== undefined) await locked(practiceLock(kidId), async () => {
    if (words.length) {
      let cards = await readKidFile(kidId, "flashcards.json", {});
      for (const t of words) cards = updateCard(cards, t.wordId!, t.correct, today()); // in the order they were answered
      await writeKidFile(kidId, "flashcards.json", cards);
    }
    if (level !== undefined) await setLevelNow(kidId, session.subject, level);
  });
  return profile;
}
