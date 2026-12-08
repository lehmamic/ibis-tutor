// ISubjectCatalog.ts – The subjects of a kid, as far as goals need them.
export interface ISubjectCatalog {
  exists(kidId: string, subjectId: string): Promise<boolean>;
}
