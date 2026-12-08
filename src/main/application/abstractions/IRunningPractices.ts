// IRunningPractices.ts – The practice a kid is doing right now, one per kind (alone, with Ibis). It lives in memory;
// the file is its copy for a crash (tutor/alone.json, tutor/current.json). A command that loads or starts one saves
// it when it succeeds, and a finished one is removed.
import type { Practice } from "../../domain/practice/Practice.ts";
import type { PracticeKind } from "../../domain/practice/types.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface IRunningPractices extends IUnitOfWorkParticipant {
  // The running practice of this kind: from memory, else the one a crash left in its file. null: none.
  load(kidId: string, kind: PracticeKind): Promise<Practice | null>;
  // A new practice takes the place of the one before.
  start(practice: Practice): void;
}
