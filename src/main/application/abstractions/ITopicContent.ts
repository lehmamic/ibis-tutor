// ITopicContent.ts – What belongs to a topic but is no aggregate: words, tasks, material and its jobs,
// worksheets, an open practice and the sessions. Changes here are written at once, under the content lock.
import type { Task, Word } from '../../domain/content/types.ts';
import type { Session, Subject } from '../../domain/kids/types.ts';
import type { Job, JobStatus, MaterialEntry } from '../../domain/material/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

// What a retag moves: everything with one of these topics (a merge), or one material with what was made from it (a move).
export type ContentRetag = { topics?: string[]; material?: string; job?: string };

export type MaterialOfTopic = {
  materialId: string;
  jobId: string;
  subjectId: string;
  topicId?: string;
  status: JobStatus;
};

// What the topic pages show, read at once.
export type TopicContent = {
  tasks: Task[];
  words: Word[];
  sessions: Session[];
  material: MaterialEntry[];
  inbox: Job[];
  subjects: Subject[];
};

export interface ITopicContent {
  // One material with its job; undefined when either is gone.
  material(kidId: string, materialId: string): Promise<MaterialOfTopic | undefined>;
  // Sets the topic of everything that matches: inbox jobs, words and tasks.
  retag(kidId: string, which: ContentRetag, topicId: string): Promise<void>;
  // Does content still use the topic (isHere: an id stands for it): words, tasks, material (jobs), worksheets, or an
  // open practice (it must find its topic again)? Goals and steps are not content: they are the kid's choice.
  // leavingJob: a job that leaves the topic in this command but is written only when it commits.
  usesTopic(
    kidId: string,
    topics: TopicProps[],
    isHere: (topicId: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean>;
  read(kidId: string): Promise<TopicContent>;
}
