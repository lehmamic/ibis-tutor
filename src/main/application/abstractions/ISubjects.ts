// ISubjects.ts – The kid adds a subject on the Fächer page (subjects.json, under the content lock).
import type { Subject } from "../../../shared/views/kids.ts";

export interface ISubjects {
  add(kidId: string, input: { name: string; book: string; color: string }): Promise<Subject>;
}
