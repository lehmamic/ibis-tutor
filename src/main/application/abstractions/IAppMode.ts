// IAppMode.ts – For kids (the parents approve) or for adults (they approve their own material, with their profile).
export interface IAppMode {
  isAdults(): boolean;
  isAdultProfile(kidId: string): boolean;
}
