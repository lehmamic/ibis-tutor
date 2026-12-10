import type { Session, Subject } from '../../domain/kids/types.ts';
import { materialView } from '../../domain/material/MaterialEntry.ts';
import type { Job, MaterialEntry } from '../../domain/material/types.ts';
import type { IJobRepository } from '../abstractions/IJobRepository.ts';
import type { IMaterialRepository } from '../abstractions/IMaterialRepository.ts';
import type { ISessionRepository } from '../abstractions/ISessionRepository.ts';
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';

export type TopicActivity = {
  sessions: Session[];
  material: MaterialEntry[];
  inbox: Job[];
  subjects: Subject[];
};

export type ActivityDeps = {
  sessions: Pick<ISessionRepository, 'recent'>;
  materials: Pick<IMaterialRepository, 'list'>;
  jobs: Pick<IJobRepository, 'readAll'>;
  subjects: Pick<ISubjectRepository, 'read'>;
};

const RECENT_SESSIONS = 30;

export async function topicActivity(deps: ActivityDeps, kidId: string): Promise<TopicActivity> {
  const [sessions, files, inbox, subjects] = await Promise.all([
    deps.sessions.recent(kidId, RECENT_SESSIONS),
    deps.materials.list(kidId),
    deps.jobs.readAll(kidId),
    deps.subjects.read(kidId),
  ]);
  const material = files.map((file) =>
    materialView(
      file,
      inbox.find((job) => job.id === file.jobId),
    ),
  );
  return { sessions, material, inbox, subjects: subjects.list() };
}
