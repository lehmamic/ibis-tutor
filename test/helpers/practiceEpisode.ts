import type { PracticeHooks } from '../../src/main/infrastructure/ibis/PracticeEpisode.ts';
import type { PracticeStart } from '../../src/shared/contracts/inputs.ts';

export type EpisodeOptions = {
  stepId?: string;
  goalId?: string;
  topicIds?: string[];
  mode?: 'learn' | 'test';
  again?: PracticeStart;
};

export async function practiceEpisode(
  kidId: string,
  subjectId: string | null,
  hooks: PracticeHooks,
  options: EpisodeOptions = {},
) {
  const { Practice } = await import('../../src/main/domain/practice/Practice.ts');
  const { PracticeEpisode } = await import('../../src/main/infrastructure/ibis/PracticeEpisode.ts');
  const { runningPractices } = await import('../../src/main/infrastructure/practice/FileRunningPractices.ts');
  const topicIds = options.topicIds ?? [];
  const practice = Practice.withIbis(
    kidId,
    {
      mode: options.mode ?? 'learn',
      subjectId,
      topicIds,
      startedAt: new Date().toISOString(),
      ...(options.stepId ? { stepId: options.stepId } : {}),
      ...(options.goalId ? { goalId: options.goalId } : {}),
    },
    options.again ? { again: options.again } : {},
  );
  runningPractices.start(practice);
  if (topicIds.length) void runningPractices.save(practice);
  return new PracticeEpisode(practice, hooks);
}
