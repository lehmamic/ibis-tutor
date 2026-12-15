export type MaterialUpload = { name: string; bytes: ArrayBuffer };

// Why add, not save: the files are written when the command saves, so a failed upload leaves no file.
export interface IMaterialStore {
  addUpload(kidId: string, files: MaterialUpload[]): string[];
  preview(kidId: string, file: string): Promise<string | null>;
  addOriginal(kidId: string, name: string, bytes: Uint8Array): void;
  original(kidId: string, name: string): Promise<string | null>;
  originalBytes(kidId: string, name: string): Promise<Uint8Array | null>;
}
