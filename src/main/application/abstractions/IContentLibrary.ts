export type TaskFilter = { topic?: string; level?: number; limit?: number };

export interface IContentLibrary {
  listTasks(kidId: string, subjectId: string, filter: TaskFilter, topicIds?: string[]): Promise<object>;
  listDueWords(kidId: string, subjectId: string, limit?: number, topicIds?: string[]): Promise<object>;
}
