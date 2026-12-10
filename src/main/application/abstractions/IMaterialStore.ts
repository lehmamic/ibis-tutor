export interface IMaterialStore {
  saveUpload(
    kidId: string,
    files: { name: string; bytes: ArrayBuffer }[],
  ): Promise<{ names: string[]; remove(): Promise<void> }>;
}
