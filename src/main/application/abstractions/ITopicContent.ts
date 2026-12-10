import type { Task, Word } from '../../domain/content/types.ts';
import type { Session, Subject } from '../../domain/kids/types.ts';
import type { Job, JobStatus, MaterialEntry } from '../../domain/material/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

export type ContentRetag = { topics?: string[]; material?: string; job?: string };

export type MaterialOfTopic = {
  materialId: string;
  jobId: string;
  subjectId: string;
  topicId?: string;
  status: JobStatus;
};

export type TopicContent = {
  tasks: Task[];
  words: Word[];
  sessions: Session[];
  material: MaterialEntry[];
  inbox: Job[];
  subjects: Subject[];
};

export interface ITopicContent {
  material(kidId: string, materialId: string): Promise<MaterialOfTopic | undefined>;
  retag(kidId: string, which: ContentRetag, topicId: string): Promise<void>;
  // Why an open practice counts: it must find its topic again. Goals and steps do not: they are the kid's choice.
  usesTopic(
    kidId: string,
    topics: TopicProps[],
    isHere: (topicId: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean>;
  read(kidId: string): Promise<TopicContent>;
}
