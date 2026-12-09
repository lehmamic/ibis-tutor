// JsonSubjectCatalog.ts – The kid's subjects (subjects.json).
import { readKidFile } from "../persistence/storage.ts";
import type { ISubjectCatalog } from "../../application/abstractions/ISubjectCatalog.ts";

export class JsonSubjectCatalog implements ISubjectCatalog {
  async exists(kidId: string, subjectId: string): Promise<boolean> {
    return (await readKidFile(kidId, "subjects.json", [])).some((s) => s.id === subjectId);
  }
}
