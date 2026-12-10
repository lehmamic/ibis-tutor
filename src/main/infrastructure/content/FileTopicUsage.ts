import path from 'node:path';

import type { IMaterialRepository } from '../../application/abstractions/IMaterialRepository.ts';
import type { ISessionRepository } from '../../application/abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../../application/abstractions/ISubjectRepository.ts';
import type { ITopicUsage, TopicActivity } from '../../application/abstractions/ITopicUsage.ts';
import type { Task } from '../../domain/content/types.ts';
import { materialView } from '../../domain/material/MaterialEntry.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { sheetTopic } from '../../domain/worksheets/sheetTopic.ts';
import { inbox } from '../jobs/JsonJobRepository.ts';
import { kidFolder, readJson } from '../persistence/storage.ts';
import { listWorksheets } from '../worksheets/JsonWorksheetRepository.ts';

const RECENT_SESSIONS = 30;

type Repositories = {
  subjects: Pick<ISubjectRepository, 'read'>;
  sessions: Pick<ISessionRepository, 'recent'>;
  materials: Pick<IMaterialRepository, 'list'>;
};

export class FileTopicUsage implements ITopicUsage {
  readonly #repositories: Repositories;

  constructor(repositories: Repositories) {
    this.#repositories = repositories;
  }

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
    const { subjects, sessions, materials } = this.#repositories;
    const [recent, files, jobs, list] = await Promise.all([
      sessions.recent(kidId, RECENT_SESSIONS),
      materials.list(kidId),
      inbox(kidId),
      subjects.read(kidId),
    ]);
    const material = files.map((e) =>
      materialView(
        e,
        jobs.find((j) => j.id === e.jobId),
      ),
    );
    return { sessions: recent, material, inbox: jobs, subjects: list.list() };
  }
}
