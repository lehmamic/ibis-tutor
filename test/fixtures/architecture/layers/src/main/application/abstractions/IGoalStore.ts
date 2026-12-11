import type { Topic } from "../../domain/Topic.ts";

export interface IGoalStore {
  names(): Promise<string[]>;
  topics(): Promise<Topic[]>;
}
