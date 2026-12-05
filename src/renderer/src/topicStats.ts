// topicStats.ts – What the pages know about each topic, from the kid's files: how well it sits (right on the first
// try in recent sessions), its tasks, words, material, stumbling blocks and goals, and whether it is current.
// The subjects page and the practice page use the same rules.
import { useMemo } from "react";
import type { Session, Topic } from "../../shared/types.ts";
import { addDays, today } from "../../shared/dates.ts";
import { stumblingBlocks } from "../../shared/progress.ts";
import { canonicalTopic } from "../../shared/topics.ts";
import { useKid } from "./store.tsx";

// How often each task or word was right on the first try in the recent sessions (by task or word id).
function taskRecord(sessions: Session[]): Map<string, { right: number; all: number }> {
  const record = new Map<string, { right: number; all: number }>();
  for (const s of sessions) for (const t of s.tasks) {
    const id = t.taskId ?? t.wordId;
    if (!id) continue;
    const r = record.get(id) ?? { right: 0, all: 0 };
    r.all++;
    if (t.correct) r.right++;
    record.set(id, r);
  }
  return record;
}
export const solveRate = (items: { id: string }[], record: Map<string, { right: number; all: number }>): number | null => {
  let right = 0, all = 0;
  for (const t of items) { const r = record.get(t.id); if (r) { right += r.right; all += r.all; } }
  return all ? right / all : null;
};

// Levin gets a new topic about every two weeks: a topic nobody touched for three weeks is not current any more
// (it moves from the cards to a list). Nothing is saved for that; practising it again makes it current.
export const RECENT_DAYS = 21;

export type TopicStats = ReturnType<typeof useTopicStats>;
export function useTopicStats() {
  const { tasks, words, sessions, goals, material: all, inbox, subjects, allTopics } = useKid();
  return useMemo(() => {
    const material = all.filter((m) => m.status !== "rejected" && m.status !== "failed"); // rejected or withdrawn material is not part of a topic
    const record = taskRecord(sessions);
    const tid = (id?: string) => canonicalTopic(allTopics, id)?.id; // an old id of a merged topic counts for the topic it went into
    const ofTopic = (t: Topic) => tasks.filter((x) => tid(x.topicId) === t.id);
    const wordsOf = (t: Topic) => words.filter((x) => tid(x.topicId) === t.id);
    const materialOf = (t: Topic) => material.filter((m) => tid(m.topicId) === t.id); // the topic of its job (material.ts, materialList)
    // Stumbling blocks of a topic: mistakes while practising its tasks and words, and blocks from its material (still current in the subject).
    const blocks = (t: Topic) => {
      const ids = new Set([...ofTopic(t), ...wordsOf(t)].map((x) => x.id));
      const fromPractice = stumblingBlocks(sessions.map((s) => ({ ...s, tasks: s.tasks.filter((x) => ids.has(x.taskId ?? x.wordId ?? "")) })), t.subject);
      const current = new Set(subjects.find((s) => s.id === t.subject)?.stumblingBlocks ?? []);
      const fromSheets = [...new Set(inbox.filter((j) => j.status === "approved" && tid(j.topicId) === t.id)
        .flatMap((j) => j.result?.stumblingBlocks ?? []))].filter((b) => current.has(b));
      return { fromPractice, fromSheets };
    };
    // Goals of a topic: the goals that name it (Goal.topicIds). A goal without topics is about the whole subject
    // and shows on the subject, not on each topic (its free lines are notes and decide nothing).
    const goalsOf = (t: Topic) => goals.filter((g) => g.status === "active" && g.subject === t.subject && (g.topicIds ?? []).some((id) => tid(id) === t.id));
    // When a topic was last worked on: made, new material, or practised (a session with one of its tasks or words).
    const topicOf = new Map([...tasks, ...words].filter((x) => x.topicId).map((x) => [x.id, tid(x.topicId)]));
    const last = new Map<string, string>();
    const touch = (id: string | undefined, day: string) => { if (id && day > (last.get(id) ?? "")) last.set(id, day); };
    for (const m of material) touch(tid(m.topicId), m.created.slice(0, 10));
    for (const s of sessions) for (const x of s.tasks) touch(topicOf.get(x.taskId ?? x.wordId ?? ""), s.date.slice(0, 10));
    const lastActive = (t: Topic) => [last.get(t.id) ?? "", (t.created ?? "").slice(0, 10)].sort().at(-1)!;
    // On a card: an active topic worked on in the last weeks, or with an exam ahead. The others rest in the list below.
    const isCurrent = (t: Topic) => t.status === "active" &&
      (lastActive(t) >= addDays(today(), -RECENT_DAYS) || goalsOf(t).some((g) => !!g.targetDate && g.targetDate >= today()));
    return {
      record, ofTopic, wordsOf, materialOf, blocks, goalsOf, lastActive, isCurrent,
      rate: (t: Topic) => solveRate([...ofTopic(t), ...wordsOf(t)], record), // tasks and flashcards together
    };
  }, [tasks, words, sessions, goals, all, inbox, subjects, allTopics]);
}
