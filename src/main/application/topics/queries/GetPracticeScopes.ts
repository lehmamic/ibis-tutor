import { z } from 'zod';

import type { PracticeScopesView, PracticeScopeView, ScopeUse } from '../../../../shared/views/practiceScopes.ts';
import { byMethod } from '../../../domain/methods/itemGroups.ts';
import {
  liveScope,
  practiceScope,
  scopeEnough,
  scopeItems,
  scopeWays,
  WHOLE_SUBJECT,
} from '../../../domain/topics/scope.ts';
import type { PracticeScope } from '../../../domain/topics/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { audibleTasks, type LearningContent, learningItems, listeningIn } from '../../methods/learningItems.ts';
import { learningSummary, type SummarySource } from '../../methods/learningSummary.ts';
import { kidId } from '../../schemas.ts';
import { topicActivity } from '../topicActivity.ts';
import type { TopicDeps } from '../TopicDeps.ts';

type Deps = Pick<
  TopicDeps,
  'topics' | 'goals' | 'content' | 'sessions' | 'materials' | 'jobs' | 'subjects' | 'learning' | 'methods' | 'clock'
>;

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

const SCREEN_USES = { screen: 'screen', flashcards: 'flashcards', mixed: 'mixed' } as const;
const PAPER_USES = { sheet: 'sheet' } as const;

type Kid = LearningContent & SummarySource;

function area(kid: Kid, subject: string, scope: PracticeScope): PracticeScopeView {
  const { topics, words } = kid;
  const subjects = listeningIn(kid.subjects, scope);
  const tasks = audibleTasks(kid.tasks, subjects);
  const onPaper = kid.tasks.filter((t) => !t.listen);
  const inside = {
    tasks: scopeItems(topics, subject, scope, tasks, 'task'),
    words: scopeItems(topics, subject, scope, words, 'word'),
    subjects,
  };
  const counts = { tasks: inside.tasks.length, words: inside.words.length };
  const ways = {
    ...scopeWays(topics, subject, scope, SCREEN_USES, tasks, words),
    ...scopeWays(topics, subject, scope, PAPER_USES, onPaper, words),
  };
  const paperTasks = scopeItems(topics, subject, scope, onPaper, 'task').length;
  const view = (use: ScopeUse) => ({
    enough: scopeEnough(use, use === 'sheet' ? paperTasks : counts.tasks, counts.words),
    ...ways[use],
  });
  return {
    subject,
    topicIds: scope.topicIds,
    limited: !!scope.limit,
    ...counts,
    empty: counts.tasks + counts.words === 0,
    learning: learningSummary(kid, inside),
    methods: byMethod(learningItems(inside), topics, kid.methods).map(({ method }) => method.name),
    ways: { sheet: view('sheet'), screen: view('screen'), flashcards: view('flashcards'), mixed: view('mixed') },
  };
}

export const GetPracticeScopesQuery = defineQuery<PracticeScopesView>()('GetPracticeScopes', schema);

export class GetPracticeScopesQueryHandler implements RequestHandler<Input, PracticeScopesView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<PracticeScopesView> {
    const [book, goals, content, learning, { subjects }] = await Promise.all([
      this.deps.topics.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.content.read(kidId),
      this.deps.learning.read(kidId),
      topicActivity(this.deps, kidId),
    ]);
    const kid: Kid = {
      topics: book.list(),
      tasks: content.tasks,
      words: content.words,
      subjects,
      methods: this.deps.methods,
      states: learning.states,
      today: this.deps.clock.today(),
    };
    const of = <T>(list: readonly T[], key: (x: T) => string, make: (x: T) => PracticeScopeView) =>
      Object.fromEntries(list.map((x) => [key(x), make(x)]));
    return {
      steps: of(
        goals.steps.map((s) => s.state),
        (s) => s.id,
        (s) => area(kid, s.subject, practiceScope(kid.topics, s, goals.goal(s.goalId)?.state)),
      ),
      goals: of(
        goals.goals.map((g) => g.state),
        (g) => g.id,
        (g) => area(kid, g.subject, practiceScope(kid.topics, undefined, g)),
      ),
      topics: of(
        kid.topics,
        (t) => t.id,
        (t) => area(kid, t.subject, { topicIds: liveScope(kid.topics, [t.id]) }),
      ),
      subjects: of(
        subjects,
        (s) => s.id,
        (s) => area(kid, s.id, WHOLE_SUBJECT),
      ),
    };
  }
}
