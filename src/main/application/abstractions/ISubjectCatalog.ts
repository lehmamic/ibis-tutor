export interface ISubjectCatalog {
  exists(kidId: string, subjectId: string): Promise<boolean>;
}
