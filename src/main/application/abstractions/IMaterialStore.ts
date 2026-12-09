// IMaterialStore.ts – Uploaded material (material.json, material/) and what its job knows. Each change keeps the
// content lock of its own (approving at the same time rewrites the same files).
import type { MaterialChange } from "../../../shared/contracts/inputs.ts";
import type { MaterialEntry } from "../../domain/material/types.ts";
import type { MaterialTree } from "../../../shared/views/material.ts";

export interface IMaterialStore {
  list(kidId: string): Promise<MaterialEntry[]>;
  overview(kidId: string): Promise<MaterialTree>;
  // parents: the parents may change approved material too, the kid only material that waits.
  correct(kidId: string, materialId: string, change: MaterialChange, parents: boolean): Promise<MaterialEntry>;
  withdraw(kidId: string, materialId: string): Promise<void>;
  // Writes the files of one upload into material/ (never over another file). remove() takes them away again.
  saveUpload(kidId: string, files: { name: string; bytes: ArrayBuffer }[]): Promise<{ names: string[]; remove(): Promise<void> }>;
}
