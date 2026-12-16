import type { PracticeKind } from '../../domain/practice/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { IRunningPractices } from '../abstractions/IRunningPractices.ts';

const PRACTICE_KINDS: readonly PracticeKind[] = ['ibis', 'alone'];

export const MOCK_EXAM = new RuleError(
  'Während der Probeprüfung gibt es keinen Spickzettel und kein Glossar.',
  'A mock exam (practice in mode test) is running; reference sheets and the glossary stay closed until it ends.',
);

type MockExamDeps = { practices: Pick<IRunningPractices, 'peek'> };

export async function mockExamRunning(deps: MockExamDeps, kidId: string): Promise<boolean> {
  const running = await Promise.all(PRACTICE_KINDS.map((kind) => deps.practices.peek(kidId, kind)));
  return running.some((p) => p && !p.isDone && p.info.mode === 'test');
}

// Why in the main process: the pages are reachable by their address, so hiding the links alone would not close them.
export async function closedDuringMockExam(deps: MockExamDeps, kidId: string): Promise<void> {
  if (await mockExamRunning(deps, kidId)) throw MOCK_EXAM;
}
