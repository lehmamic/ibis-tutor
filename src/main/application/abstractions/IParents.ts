// IParents.ts – The parents' password (only its fingerprint is saved) and the lock it opens (ParentsLock).
export interface IParentsPassword {
  hasPassword(): Promise<boolean>;
  set(password: string): Promise<void>;
  check(password: string): Promise<boolean>;
  // The saved fingerprint, to guard «Standardordner verwenden» when the chosen data folder goes missing.
  fingerprint(): Promise<unknown>;
  matches(fingerprint: unknown, password: string): Promise<boolean>;
}

export interface IParentsLock {
  isOpen(): boolean;
  unlock(): void;
  lock(): void;
}
