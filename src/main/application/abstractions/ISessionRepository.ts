import type { Session } from '../../domain/kids/types.ts';
import type { SessionRecord } from '../../domain/progress/SessionRecord.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

// Why add gives the file name at once: a checked worksheet keeps it, and both are saved in the same commit.
// Why `added`: an event handler in the same command must see the session the command just added.
// Why an optional id: a practice's session gets a fixed file, so a finish that runs again overwrites it.
export interface ISessionRepository extends IUnitOfWorkParticipant {
  add(kidId: string, session: Session, id?: string): string;
  load(kidId: string, file: string): Promise<SessionRecord | null>;
  ofPractice(kidId: string, id: string): Promise<SessionRecord | null>;
  recent(kidId: string, count: number): Promise<Session[]>;
  added(kidId: string): Session[];
  subjectsWithSessions(kidId: string): Promise<Set<string>>;
}
