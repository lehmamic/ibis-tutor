export type MaterialUpload = { name: string; bytes: ArrayBuffer };

// Why add, not save: the files are written when the command saves, so a failed upload leaves no file.
export interface IMaterialStore {
  addUpload(kidId: string, files: MaterialUpload[]): string[];
  preview(kidId: string, file: string): Promise<string | null>;
}
