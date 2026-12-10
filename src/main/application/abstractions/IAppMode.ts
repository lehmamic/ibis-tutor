export interface IAppMode {
  isAdults(): boolean;
  isAdultProfile(kidId: string): boolean;
  hiddenFromList(kidId: string): boolean;
  adultProfileId(): Promise<string>;
  // Why: while the data folder moves nothing may be written, so this never makes a profile.
  knownAdultProfile(): Promise<string | null>;
}
