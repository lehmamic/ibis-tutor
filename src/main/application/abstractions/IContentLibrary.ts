// IContentLibrary.ts – What there is to practise, for Ibis' tools: approved tasks with how they went lately, and
// the flashcard words due today. topicIds: only these topics ([] or none: the whole subject).
export type TaskFilter = { topic?: string; level?: number; limit?: number };

export interface IContentLibrary {
  // Throws for a subject the kid does not have.
  listTasks(kidId: string, subjectId: string, filter: TaskFilter, topicIds?: string[]): Promise<object>;
  listDueWords(kidId: string, subjectId: string, limit?: number, topicIds?: string[]): Promise<object>;
}
