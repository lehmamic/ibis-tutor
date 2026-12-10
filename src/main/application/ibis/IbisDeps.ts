// IbisDeps.ts – What the Ibis use cases need: the panel and the running conversations, what there is to practise, and the
// topics and goals a list for Ibis is scoped by.
import type { IContentLibrary } from "../abstractions/IContentLibrary.ts";
import type { IIbisSessions } from "../abstractions/IIbisSessions.ts";
import type { IGoalRepository } from "../abstractions/IGoalRepository.ts";
import type { ITopicRepository } from "../abstractions/ITopicRepository.ts";

export type IbisDeps = {
  ibis: IIbisSessions;
  library: IContentLibrary;
  topics: Pick<ITopicRepository, "read">;
  goals: Pick<IGoalRepository, "read">;
};
