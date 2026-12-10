export interface IIdGenerator {
  newId(prefix: string): string;
}
