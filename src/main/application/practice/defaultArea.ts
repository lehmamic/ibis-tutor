import type { StepKind } from '../../domain/goals/types.ts';
import { repeatsHomework } from '../../domain/material/homework.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import { chooseArea, type PracticeArea } from '../../domain/practice/practiceArea.ts';
import { liveTopics, practiceScope, scopeItems } from '../../domain/topics/scope.ts';
import type { ItemKind, PracticeScope, TopicProps } from '../../domain/topics/types.ts';
import { SHEET_TASKS } from '../../domain/worksheets/Worksheet.ts';
import { homeworkNow } from '../methods/homeworkNow.ts';
import { audibleTasks, type LearningContent, listeningIn } from '../methods/learningItems.ts';
import { roundHolds } from '../methods/nextRound.ts';
import { currentTopicIds, topicLives } from '../topics/currentTopics.ts';
import { topicActivity } from '../topics/topicActivity.ts';
import type { PracticeDeps } from './PracticeDeps.ts';

export type AreaUse = 'ibis' | 'alone' | 'flashcards' | 'sheet';

const FITTING_STEPS: Record<AreaUse, readonly StepKind[]> = {
  ibis: ['practice', 'review', 'finalPass'],
  alone: ['practice', 'review'],
  flashcards: ['flashcards'],
  sheet: ['practice', 'flashcards', 'worksheet', 'practiceTest', 'review'],
};

// Why a sheet needs more: a sheet with fewer tasks is refused, so such an area would block the sheet.
const LEAST: Record<AreaUse, number> = { ibis: 1, alone: 1, flashcards: 1, sheet: SHEET_TASKS.min };

export type AreaDeps = Pick<
  PracticeDeps,
  'goals' | 'topics' | 'missions' | 'sessions' | 'materials' | 'jobs' | 'subjects' | 'clock'
>;

export type AreaContent = LearningContent & { states: ItemStates };

// Why a shortest name: a blank or very short name is part of every line.
const SHORTEST_NAME = 3;

const nameIn = (name: string, lines: readonly string[]) => {
  const n = name.trim().toLowerCase();
  return n.length >= SHORTEST_NAME && lines.some((line) => line.toLowerCase().includes(n));
};

const ONLY: Partial<Record<AreaUse, ItemKind>> = { alone: 'task', flashcards: 'word' };

export async function defaultArea(
  deps: AreaDeps,
  kidId: string,
  subjectId: string,
  use: AreaUse,
  given: AreaContent,
): Promise<PracticeArea | undefined> {
  const [book, goalBook, missions, activity, homework] = await Promise.all([
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.missions.read(kidId),
    topicActivity(deps, kidId),
    homeworkNow(deps, kidId),
  ]);
  // Why: a round never takes tasks of the open homework, so an area with only such tasks would start nothing.
  const content = { ...given, tasks: given.tasks.filter((t) => !repeatsHomework(t.question, homework)) };
  const today = deps.clock.today();
  const topics = book.list();
  const goals = goalBook.goals.map((g) => g.state);
  const forPaper = use === 'sheet';
  const tasksIn = (scope: PracticeScope) =>
    audibleTasks(content.tasks, listeningIn(content.subjects, forPaper ? { listening: false } : scope));
  const items = (scope: PracticeScope) => [
    ...(ONLY[use] === 'task' ? [] : scopeItems(topics, subjectId, scope, content.words, 'word')),
    ...(ONLY[use] === 'word' ? [] : scopeItems(topics, subjectId, scope, tasksIn(scope), 'task')),
  ];
  const holds = (scope: PracticeScope) => items(scope).length >= LEAST[use];
  const hasGaps = (scope: PracticeScope) => holds(scope) && items(scope).some((x) => !content.states[x.id]);
  const ofTopic = (t: TopicProps) => ({ topicIds: [t.id] });
  const stepsToday = goalBook.steps
    .map((s) => s.state)
    .filter((s) => s.subject === subjectId && s.date === today && s.status === 'open')
    .filter((s) => FITTING_STEPS[use].includes(s.kind))
    .filter(
      (s) =>
        roundHolds(
          { topics, content },
          {
            subjectId,
            scope: practiceScope(topics, s, goalBook.goal(s.goalId)?.state),
            step: s,
            only: ONLY[use],
            forPaper,
          },
        ) >= LEAST[use],
    )
    .map((s) => s.id);
  const examsWithGaps = goals
    .filter((g) => g.status === 'active' && g.kind === 'exam' && g.subject === subjectId)
    .filter((g) => !!g.targetDate && g.targetDate >= today)
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))
    .filter((g) => hasGaps(practiceScope(topics, undefined, g)))
    .map((g) => g.id);
  const material = activity.material.filter((m) => m.status !== 'rejected' && m.status !== 'failed');
  const lives = topicLives({
    topics,
    items: [...content.tasks, ...content.words],
    sessions: activity.sessions,
    material,
    goals,
    today,
  });
  const byId = new Map(topics.map((t) => [t.id, t]));
  const currentTopics = currentTopicIds(lives, topics, subjectId).filter((id) => holds(ofTopic(byId.get(id)!)));
  const success = missions.forSubject(subjectId)?.success ?? [];
  const missionTopics = liveTopics(topics)
    .filter((t) => t.subject === subjectId && t.status === 'active' && nameIn(t.name, success))
    .filter((t) => holds(ofTopic(t)))
    .map((t) => t.id);
  return chooseArea({ stepsToday, examsWithGaps, currentTopics, missionTopics });
}
