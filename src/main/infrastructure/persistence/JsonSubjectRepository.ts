import fs from 'node:fs/promises';
import path from 'node:path';

import type { ISubjectRepository } from '../../application/abstractions/ISubjectRepository.ts';
import type { Subject } from '../../domain/kids/types.ts';
import { type SubjectFiles, SubjectList } from '../../domain/subjects/SubjectList.ts';
import { AggregateSessions } from './AggregateSessions.ts';
import { kidFolder, readKidFile, writeKidFile } from './storage.ts';

export class JsonSubjectRepository extends AggregateSessions<SubjectFiles, SubjectList> implements ISubjectRepository {
  protected readonly fileNames: readonly 'subjects'[] = ['subjects'];

  protected async readFiles(kidId: string): Promise<SubjectFiles> {
    return { subjects: await readKidFile(kidId, 'subjects.json', []) };
  }

  protected writeFile(kidId: string, _name: 'subjects', content: Subject[]): Promise<void> {
    return writeKidFile(kidId, 'subjects.json', content);
  }

  protected restore(kidId: string, files: SubjectFiles): SubjectList {
    return SubjectList.restore(kidId, files.subjects);
  }

  async exists(kidId: string, subjectId: string): Promise<boolean> {
    return (await this.read(kidId)).has(subjectId);
  }

  // Why outside a unit of work: a new kid has none yet. An existing file is never written over.
  async create(kidId: string, subjects: Subject[]): Promise<void> {
    try {
      await fs.access(path.join(kidFolder(kidId), 'subjects.json'));
      return;
    } catch {
      await writeKidFile(kidId, 'subjects.json', SubjectList.restore(kidId, subjects).toFiles().subjects);
    }
  }
}
