// SubjectDeps.ts – What the subject use cases need: the subjects and the colours a new subject can get.
import type { ISubjectRepository } from '../abstractions/ISubjectRepository.ts';

export type SubjectDeps = {
  subjects: ISubjectRepository;
};
