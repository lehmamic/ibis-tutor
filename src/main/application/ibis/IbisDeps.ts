import type { IContentLibrary } from '../abstractions/IContentLibrary.ts';
import type { IGoalRepository } from '../abstractions/IGoalRepository.ts';
import type { IIbisSessions } from '../abstractions/IIbisSessions.ts';
import type { ITopicRepository } from '../abstractions/ITopicRepository.ts';

export type IbisDeps = {
  ibis: IIbisSessions;
  library: IContentLibrary;
  topics: Pick<ITopicRepository, 'read'>;
  goals: Pick<IGoalRepository, 'read'>;
};
