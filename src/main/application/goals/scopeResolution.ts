import type { GoalScope } from '../../domain/goals/types.ts';
import { checkLimit, limitFits, resolveScope, type ScopeResolution } from '../../domain/topics/resolveScope.ts';
import { isResolved } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { approvedSources } from '../../domain/workspace/sources.ts';
import type { GoalDeps } from './GoalDeps.ts';

export type ScopeDeps = Pick<GoalDeps, 'topics' | 'content' | 'materials' | 'jobs'>;

export async function resolveGoalScope(
  deps: ScopeDeps,
  kidId: string,
  subject: string,
  scope: GoalScope,
  known?: readonly TopicProps[],
): Promise<ScopeResolution> {
  const [topics, content, files, jobs] = await Promise.all([
    known ?? deps.topics.read(kidId).then((b) => b.list()),
    deps.content.read(kidId),
    deps.materials.list(kidId),
    deps.jobs.readAll(kidId),
  ]);
  return resolveScope({
    topics,
    subject,
    scope,
    materials: approvedSources(files, jobs, topics),
    words: content.words,
    tasks: content.tasks,
  });
}

export type ScopeCheck = 'ok' | 'reopen';

// Why reopen: the kid changed the topics in the form and the earlier resolution no longer fits them. The words stay
// and Ibis is told to resolve them again; a resolution that Ibis sends itself is refused instead.
export async function checkChangedScope(
  deps: ScopeDeps,
  kidId: string,
  subject: string,
  scope: GoalScope,
  topics: readonly TopicProps[],
  sentResolution: boolean,
): Promise<ScopeCheck> {
  if (!isResolved(scope.limit)) return 'ok';
  const resolution = await resolveGoalScope(deps, kidId, subject, scope, topics);
  if (sentResolution) checkLimit(resolution);
  return limitFits(resolution) ? 'ok' : 'reopen';
}

// Why the topics are passed in: a command checks against its own topic book, new topics included.
export async function checkGoalScope(
  deps: ScopeDeps,
  kidId: string,
  subject: string,
  scope: GoalScope,
  topics: readonly TopicProps[],
): Promise<void> {
  if (isResolved(scope.limit)) checkLimit(await resolveGoalScope(deps, kidId, subject, scope, topics));
}
