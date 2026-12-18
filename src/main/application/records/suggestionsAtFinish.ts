import { type LearningPhase, topicPhase } from '../../domain/methods/phase.ts';
import type { BlockAnswer } from '../../domain/methods/stumblingBlocks.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { MAX_RECORD_ITEMS } from '../../domain/records/LearningRecordLog.ts';
import { type RecordSuggestion, recordSuggestions, type TopicChange } from '../../domain/records/suggestions.ts';
import { sameTopic } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { learningSummary } from '../methods/learningSummary.ts';
import { statesDuring } from '../methods/nextRound.ts';
import { answersByTopic, BLOCK_HISTORY_SESSIONS, topicBlocks } from '../methods/topicBlocks.ts';
import type { PracticeDeps } from '../practice/PracticeDeps.ts';

type Deps = Pick<PracticeDeps, 'record' | 'topics' | 'sessions' | 'jobs' | 'records' | 'methods' | 'clock'>;

// Why only words and tasks: a learning record names what the child knows, not the way it was practised.
function firstTry(
  answers: readonly BlockAnswer[],
  known: ReadonlySet<string>,
  wordsAndTasks: ReadonlySet<string>,
): string[] {
  const first = new Map<string, boolean>();
  for (const a of answers) if (!first.has(a.itemId)) first.set(a.itemId, a.correct);
  return [...first]
    .filter(([id, right]) => right && !known.has(id) && wordsAndTasks.has(id))
    .map(([id]) => id)
    .slice(0, MAX_RECORD_ITEMS);
}

// Why before the practice is saved: the states and sessions read here are still those without this practice.
export async function suggestionsAtFinish(deps: Deps, kidId: string, practice: Practice): Promise<RecordSuggestion[]> {
  const session = practice.toSession(deps.clock.now());
  if (!session) return [];
  const [content, book, sessions, jobs, records] = await Promise.all([
    deps.record.read(kidId),
    deps.topics.read(kidId),
    deps.sessions.recent(kidId, BLOCK_HISTORY_SESSIONS),
    deps.jobs.readAll(kidId),
    deps.records.read(kidId),
  ]);
  const topics = book.list();
  const today = deps.clock.today();
  const base = { topics, content, subjects: content.subjects, jobs };
  const withSession = [...sessions, session];
  const blocks = { before: topicBlocks({ ...base, sessions }), after: topicBlocks({ ...base, sessions: withSession }) };
  const answers = answersByTopic({ ...base, sessions: withSession });
  const states = {
    before: content.states,
    after: statesDuring({ methods: deps.methods, topics, content, states: content.states, today }, practice),
  };
  const phaseOf = (topic: TopicProps, at: ItemStates): LearningPhase => {
    const own = <T extends { topicId?: string }>(list: readonly T[]) =>
      list.filter((x) => sameTopic(topics, x.topicId, topic.id));
    const source = { methods: deps.methods, topics, states: at, today };
    return topicPhase(learningSummary(source, { ...content, tasks: own(content.tasks), words: own(content.words) }));
  };
  const known = records.priorKnowledgeItems();
  const wordsAndTasks = new Set([...content.words, ...content.tasks].map((x) => x.id));
  const practised = [...answersByTopic({ ...base, sessions: [session] }).keys()];
  const changes = practised.flatMap((topicId): TopicChange[] => {
    const topic = topics.find((t) => t.id === topicId);
    if (!topic) return [];
    const empty = { active: [], cleared: [] };
    return [
      {
        subjectId: topic.subject,
        topicId,
        topic: topic.name,
        before: { phase: phaseOf(topic, states.before), blocks: blocks.before.get(topicId) ?? empty },
        after: { phase: phaseOf(topic, states.after), blocks: blocks.after.get(topicId) ?? empty },
        firstTry: firstTry(answers.get(topicId) ?? [], known, wordsAndTasks),
      },
    ];
  });
  return recordSuggestions(changes, records.list({ activeOnly: true }));
}
