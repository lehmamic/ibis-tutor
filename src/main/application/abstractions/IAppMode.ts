// IAppMode.ts – For kids (the parents approve) or for adults (they approve their own material, with their profile).
export interface IAppMode {
  isAdults(): boolean;
  isAdultProfile(kidId: string): boolean;
  // Not a kid in the list: the adults' own profile, and in the kids mode the old one adults used (migration v3).
  hiddenFromList(kidId: string): boolean;
  // The profile adults learn with: made on first use (the same as before, if there was one).
  adultProfileId(): Promise<string>;
  // The profile adults learn with, without making one (while the data folder moves nothing is written).
  knownAdultProfile(): Promise<string | null>;
}
