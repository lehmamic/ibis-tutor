// IDataFolder.ts – The state of the data folder: the chosen one is missing, or the app moves to another one.
export interface IDataFolder {
  readonly missing: boolean;
  readonly moving: boolean;
}
