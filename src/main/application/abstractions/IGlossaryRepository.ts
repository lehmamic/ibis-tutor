import type { Glossary } from '../../domain/workspace/Glossary.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IGlossaryRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<Glossary>;
  read(kidId: string): Promise<Glossary>;
}
