import path from 'node:path';

import type {
  ContentRetag,
  ITopicContent,
  MaterialOfTopic,
  TopicContent,
} from '../../application/abstractions/ITopicContent.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { sheetTopic } from '../../domain/worksheets/sheetTopic.ts';
import { inbox, saveJob } from '../jobs/JsonJobRepository.ts';
import { materialList } from '../material/FileMaterialStore.ts';
import { kidFolder, readJson, readKidFile, recentSessions, writeKidFile } from '../persistence/storage.ts';
import { listWorksheets } from '../worksheets/JsonWorksheetRepository.ts';

export class FileTopicContent implements ITopicContent {
  async material(kidId: string, materialId: string): Promise<MaterialOfTopic | undefined> {
    const entry = (await readKidFile(kidId, 'material.json', [])).find((e) => e.id === materialId);
    const job = entry && (await inbox(kidId)).find((j) => j.id === entry.jobId);
    if (!entry || !job) return undefined;
    return {
      materialId,
      jobId: job.id,
      subjectId: job.subjectId,
      ...(job.topicId ? { topicId: job.topicId } : {}),
      status: job.status,
    };
  }

  // Why no lock here: callers of retag hold the content lock, so nobody writes these files in between.
  async retag(kidId: string, which: ContentRetag, topicId: string): Promise<void> {
    const byTopic = (id?: string) => !!id && !!which.topics?.includes(id);
    const made = (x: { topicId?: string; materialId?: string }) =>
      byTopic(x.topicId) || (!!which.material && x.materialId === which.material);

    const words = await readKidFile(kidId, 'words.json', []);
    if (words.some(made)) {
      for (const w of words) if (made(w)) w.topicId = topicId;
      await writeKidFile(kidId, 'words.json', words);
    }
    const tasks = await readKidFile(kidId, 'tasks.json', []);
    if (tasks.some(made)) {
      for (const t of tasks) if (made(t)) t.topicId = topicId;
      await writeKidFile(kidId, 'tasks.json', tasks);
    }
    for (const job of await inbox(kidId)) {
      if (!byTopic(job.topicId) && job.id !== which.job) continue;
      job.topicId = topicId;
      delete job.suggestedTopic;
      await saveJob(kidId, job);
    }
    // Why no worksheets: a sheet with a merged topic's id leads on through the pointer, and rewriting them
    // here would race with their own writer (checking a returned sheet).
  }

  async usesTopic(
    kidId: string,
    topics: TopicProps[],
    isHere: (topicId: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean> {
    type Open = { topicId?: string; topicIds?: string[] } | null;
    const open = await Promise.all(
      ['current.json', 'alone.json'].map((f) => readJson<Open>(path.join(kidFolder(kidId), 'tutor', f), null)),
    );
    const [words, tasks, jobs, sheets] = await Promise.all([
      readKidFile(kidId, 'words.json', []),
      readKidFile(kidId, 'tasks.json', []),
      inbox(kidId),
      listWorksheets(kidId),
    ]);
    return (
      open.some((practice) => [...(practice?.topicIds ?? []), practice?.topicId].some(isHere)) ||
      words.some((w) => isHere(w.topicId)) ||
      tasks.some((t) => isHere(t.topicId)) ||
      jobs.some((j) => j.id !== leavingJob && isHere(j.topicId) && j.status !== 'rejected' && j.status !== 'failed') ||
      sheets.some((w) => isHere(sheetTopic(topics, w, tasks)?.id))
    );
  }

  async read(kidId: string): Promise<TopicContent> {
    const [tasks, words, sessions, material, jobs, subjects] = await Promise.all([
      readKidFile(kidId, 'tasks.json', []),
      readKidFile(kidId, 'words.json', []),
      recentSessions(kidId),
      materialList(kidId),
      inbox(kidId),
      readKidFile(kidId, 'subjects.json', []),
    ]);
    return { tasks, words, sessions, material, inbox: jobs, subjects };
  }
}
