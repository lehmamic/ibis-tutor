// IMaterialRepository.ts – The kid's material entries (material.json), each with its job. Inside a command: the same
// entry every time; material.json is written when the command commits (new and removed entries), its job by the job
// repository (IJobRepository), which commits after it.
import type { MaterialEntry } from "../../domain/material/MaterialEntry.ts";
import type { MaterialFile } from "../../domain/material/types.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface IMaterialRepository extends IUnitOfWorkParticipant {
  // null: no such entry. The job is null when its file is gone.
  load(kidId: string, materialId: string): Promise<MaterialEntry | null>;
  // A new entry and its new job (MaterialEntry.upload).
  add(entry: MaterialEntry): void;
  list(kidId: string): Promise<MaterialFile[]>;
}
