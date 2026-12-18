import { daysBetween } from '../../../shared/contracts/dates.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { isNarrowed, scopeItems } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { ItemKind, ScopeItem } from '../../domain/topics/types.ts';
import { schoolWays } from '../../domain/workspace/schoolWays.ts';
import { listeningIn } from '../methods/learningItems.ts';
import { learningSummary } from '../methods/learningSummary.ts';
import { loadTopicBlocks, subjectBlocks } from '../methods/topicBlocks.ts';
import { scopeText } from '../topics/scopeText.ts';
import { missionBriefs } from '../workspace/workspace.ts';
import type { IbisDeps } from './IbisDeps.ts';

const LAST_SESSIONS = 5;
const SOON_DAYS = 28;
const MISTAKES_SHOWN = 4;

export async function learner(deps: IbisDeps, kidId: string, practice: Practice): Promise<object> {
  const [book, goalBook, profile, subjects, content, sessions, briefs, notes] = await Promise.all([
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.profiles.read(kidId),
    deps.subjects.read(kidId),
    deps.record.read(kidId),
    deps.record.recentSessions(kidId, LAST_SESSIONS),
    missionBriefs(deps.workspace, kidId),
    deps.notes.read(kidId),
  ]);
  const topics = book.list();
  const blocks = await loadTopicBlocks(deps, kidId, { topics, content, subjects: subjects.list() });
  const goals = goalBook.goals.map((g) => g.state);
  const { subjectId } = practice.info;
  const scope = practice.scope;
  const now = deps.clock.today();
  const kid = profile.state;
  return {
    today: now,
    kid: { nickname: kid.nickname, age: kid.age, grade: kid.grade, about: kid.about, maxMinutes: kid.maxMinutes },
    subjects: subjects.list().map((s) => {
      // Why: this session's subject counts only its scope, as list_tasks and next_round show it.
      const mine = <T extends ScopeItem & { subject: string }>(all: T[], kind: ItemKind) =>
        s.id === subjectId ? scopeItems(topics, s.id, scope, all, kind) : all.filter((x) => x.subject === s.id);
      const own = { tasks: mine(content.tasks, 'task'), words: mine(content.words, 'word') };
      const inScopeSubjects = s.id === subjectId ? listeningIn(content.subjects, scope) : content.subjects;
      return {
        id: s.id,
        name: s.name,
        stumblingBlocks: subjectBlocks(blocks, topics, s.id),
        schoolWays: schoolWays(notes.list(), topics, { subjectId: s.id }),
        ...briefs[s.id],
        tasks: own.tasks.length,
        words: own.words.length,
        learning: learningSummary(
          { methods: deps.methods, topics, states: content.states, today: now },
          {
            ...own,
            subjects: inScopeSubjects,
          },
        ),
      };
    }),
    soon: goalBook.appointments
      .filter((a) => {
        const d = daysBetween(now, a.date);
        return d >= 0 && d <= SOON_DAYS;
      })
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((a) => ({
        type: a.type,
        subject: a.subject,
        title: a.title,
        date: a.date,
        inDays: daysBetween(now, a.date),
      })),
    lastSessions: sessions.map((s) => ({
      date: s.date.slice(0, 10),
      subject: s.subject,
      ...(scopeText(topics, goals, s) ? { practised: scopeText(topics, goals, s) } : {}),
      mode: s.mode,
      right: s.correct,
      of: s.total,
      mistakes: [...new Set(s.tasks.filter((t) => !t.correct && t.tag).map((t) => t.tag))].slice(0, MISTAKES_SHOWN),
      summary: s.summary,
    })),
    thisSession: {
      subject: subjectId,
      ...(scope.topicIds.length
        ? { onlyTopics: scope.topicIds.map((id) => canonical(topics, id)?.name).filter((n): n is string => !!n) }
        : {}),
      ...(scope.limit ? { limit: scopeText(topics, goals, { goalId: practice.info.goalId, limit: scope.limit }) } : {}),
      ...(isNarrowed(scope) ? { note: 'tasks, words and learning of this subject count only this scope' } : {}),
      tasksShown: practice.shownCount,
      finished: practice.finished.length,
    },
  };
}
