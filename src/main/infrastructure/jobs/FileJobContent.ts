// FileJobContent.ts – What an approved job changes in the kid's folder: subjects.json (a new subject, the count of
// material and the stumbling blocks), words.json and tasks.json. The callers hold the content lock.
import { kidExists, readKidFile, writeKidFile } from "../persistence/storage.ts";
import { findOrMakeSubjectNow } from "../content/subjects.ts";
import type { IJobContent } from "../../application/abstractions/IJobContent.ts";
import type { Job } from "../../../shared/views/material.ts";
import type { Subject } from "../../../shared/views/kids.ts";
import type { Task, Word } from "../../../shared/views/content.ts";

export class FileJobContent implements IJobContent {
  kidExists(kidId: string): Promise<boolean> {
    return kidExists(kidId);
  }

  findOrMakeSubject(kidId: string, input: { name: string; color?: string }): Promise<Subject> {
    return findOrMakeSubjectNow(kidId, input, true);
  }

  // Each file is checked on its own: after a half saved approval (the app stopped in between, the job still waits)
  // a second one adds only what is missing. Every word and task knows the job it came from (jobId; older ones got it
  // in migration v5), so nothing is ever found by its title.
  async addToPractice(kidId: string, job: Readonly<Job>): Promise<void> {
    const result = job.result;
    if (!result) return;
    const stamp = Date.now().toString(36);
    const source = job.title; // only shown
    const origin = { jobId: job.id, ...(job.materialId ? { materialId: job.materialId } : {}), ...(job.topicId ? { topicId: job.topicId } : {}) };
    const fromThis = (x: { jobId?: string }) => x.jobId === job.id;
    const words: Word[] = await readKidFile(kidId, "words.json", []);
    const addWords = !words.some(fromThis);
    if (addWords && result.words.length) {
      result.words.forEach((w, i) => words.push({ id: `w-${stamp}-${i}`, subject: job.subjectId, question: w.question, answer: w.answer, source,
        ...(job.topics?.[0] ? { topic: job.topics[0] } : {}), ...origin }));
      await writeKidFile(kidId, "words.json", words);
    }
    const tasks: Task[] = await readKidFile(kidId, "tasks.json", []);
    const addTasks = !tasks.some(fromThis);
    if (addTasks && result.tasks.length) {
      result.tasks.forEach((t, i) => tasks.push({ ...t, id: `t-${stamp}-${i}`, subject: job.subjectId, source, ...origin }));
      await writeKidFile(kidId, "tasks.json", tasks);
    }
    // The subject counts the material once: when some of its words or tasks came in just now (a half saved
    // approval stopped before the subject was written), or when it has none at all.
    const addedNow = (addWords && result.words.length > 0) || (addTasks && result.tasks.length > 0) || (!result.words.length && !result.tasks.length);
    const subjects: Subject[] = await readKidFile(kidId, "subjects.json", []);
    const s = subjects.find((x) => x.id === job.subjectId);
    if (s && addedNow) {
      s.material = (s.material || 0) + 1;
      s.stumblingBlocks = [...new Set([...result.stumblingBlocks, ...s.stumblingBlocks])].slice(0, 6);
      await writeKidFile(kidId, "subjects.json", subjects);
    }
  }
}
