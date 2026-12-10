import type { IDataFolder } from './IDataFolder.ts';

export type FolderCheck = { path: string; ibisData: boolean };

export interface IDataFolderLocation extends IDataFolder {
  readonly home: string;
  readonly fixed: boolean;
  setMoving(moving: boolean): void;
  // Why: the location file keeps a copy of the parents' fingerprint, so «Standardordner verwenden» stays
  // guarded while the chosen folder is missing.
  chosenLock(): unknown;
  refreshLock(fingerprint: unknown): Promise<void>;
  forgetChosen(): Promise<void>;
  checkTarget(folder: string, confirmed?: boolean): Promise<FolderCheck>;
  change(folder: string, how: 'copy' | 'use', lock: unknown): Promise<void>;
  lockIn(folder: string): Promise<unknown>;
}
