// ISubjects.ts – The kid adds a subject on the Fächer page (subjects.json, under the content lock).
import type { Subject } from "../../domain/kids/types.ts";

export interface ISubjects {
  add(kidId: string, input: { name: string; book: string; color: string }): Promise<Subject>;
}
