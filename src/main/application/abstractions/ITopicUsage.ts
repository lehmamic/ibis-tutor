import type { Task } from '../../domain/content/types.ts';
import type { Session, Subject } from '../../domain/kids/types.ts';
import type { Job, MaterialEntry } from '../../domain/material/types.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

export type TopicActivity = {
  sessions: Session[];
  material: MaterialEntry[];
  inbox: Job[];
  subjects: Subject[];
};

export interface ITopicUsage {
  // Why an open practice counts: it must find its topic again. Goals and steps do not: they are the kid's choice.
  usesTopic(
    kidId: string,
    topics: TopicProps[],
    tasks: readonly Readonly<Task>[],
    isHere: (topicId: string | undefined) => boolean,
    leavingJob?: string,
  ): Promise<boolean>;
  activity(kidId: string): Promise<TopicActivity>;
}
