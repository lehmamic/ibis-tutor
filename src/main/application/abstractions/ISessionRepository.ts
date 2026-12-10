import type { Session } from '../../domain/kids/types.ts';
import type { SessionRecord } from '../../domain/progress/SessionRecord.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

// Why add gives the file name at once: a checked worksheet keeps it, and both are saved in the same commit.
export interface ISessionRepository extends IUnitOfWorkParticipant {
  add(kidId: string, session: Session): string;
  load(kidId: string, file: string): Promise<SessionRecord | null>;
  recent(kidId: string, count: number): Promise<Session[]>;
  subjectsWithSessions(kidId: string): Promise<Set<string>>;
}
