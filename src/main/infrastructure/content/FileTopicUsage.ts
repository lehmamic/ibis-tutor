import path from 'node:path';

import type { ITopicUsage, TopicActivity } from '../../application/abstractions/ITopicUsage.ts';
import type { Task } from '../../domain/content/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { sheetTopic } from '../../domain/worksheets/sheetTopic.ts';
import { inbox } from '../jobs/JsonJobRepository.ts';
import { materialList } from '../material/FileMaterialStore.ts';
import { kidFolder, readJson, readKidFile, recentSessions } from '../persistence/storage.ts';
import { listWorksheets } from '../worksheets/JsonWorksheetRepository.ts';

export class FileTopicUsage implements ITopicUsage {
  async usesTopic(
    kidId: string,
    topics: TopicProps[],
    tasks: readonly Readonly<Task>[],
    isHere: (topicId: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean> {
    type Open = { topicId?: string; topicIds?: string[] } | null;
    const open = await Promise.all(
      ['current.json', 'alone.json'].map((f) => readJson<Open>(path.join(kidFolder(kidId), 'tutor', f), null)),
    );
    const [jobs, sheets] = await Promise.all([inbox(kidId), listWorksheets(kidId)]);
    return (
      open.some((practice) => [...(practice?.topicIds ?? []), practice?.topicId].some(isHere)) ||
      jobs.some((j) => j.id !== leavingJob && isHere(j.topicId) && j.status !== 'rejected' && j.status !== 'failed') ||
      sheets.some((w) => isHere(sheetTopic(topics, w, [...tasks])?.id))
    );
  }

  async activity(kidId: string): Promise<TopicActivity> {
    const [sessions, material, jobs, subjects] = await Promise.all([
      recentSessions(kidId),
      materialList(kidId),
      inbox(kidId),
      readKidFile(kidId, 'subjects.json', []),
    ]);
    return { sessions, material, inbox: jobs, subjects };
  }
}
