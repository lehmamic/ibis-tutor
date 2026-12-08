// IIdGenerator.ts – New ids like "g-mi8x2k-3" (the prefix says what it is).
export interface IIdGenerator {
  newId(prefix: string): string;
}
