// IDataFolderLocation.ts – Where the data folder is and how it moves: picked in the settings, copied or used as it
// is, then the app starts again. The location file outside the data folder keeps the choice (and a copy of the
// parents' password fingerprint, for «Standardordner verwenden» while the chosen folder is missing).
import type { IDataFolder } from './IDataFolder.ts';

export type FolderCheck = { path: string; ibisData: boolean };

export interface IDataFolderLocation extends IDataFolder {
  readonly home: string;
  // IBIS_HOME is set: the folder cannot be changed in the app.
  readonly fixed: boolean;
  setMoving(moving: boolean): void;
  // The fingerprint saved with the chosen folder (null: none).
  chosenLock(): unknown;
  refreshLock(fingerprint: unknown): Promise<void>;
  forgetChosen(): Promise<void>;
  checkTarget(folder: string, confirmed?: boolean): Promise<FolderCheck>;
  change(folder: string, how: 'copy' | 'use', lock: unknown): Promise<void>;
  // The parents' fingerprint saved in another data folder (null: none).
  lockIn(folder: string): Promise<unknown>;
}
