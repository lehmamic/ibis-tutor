import { ALONE_KINDS } from '../../../shared/contracts/plan.ts';
import type { Profile } from '../../domain/kids/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { rightFirstTry } from '../../domain/practice/Practice.ts';
import type { PracticeInfo, PracticeKind } from '../../domain/practice/types.ts';
import { cardAfter } from '../../domain/progress/flashcards.ts';
import { subjectLevelAfter } from '../../domain/progress/level.ts';
import { scopeText } from '../topics/scopeText.ts';
import type { PracticeDeps } from './PracticeDeps.ts';

export type FinishOptions = {
  summary?: string;
  level?: number;
  recovered?: boolean;
};

export type PracticeResult = {
  right: number;
  total: number;
  stars: number;
  profile?: Profile;
  info: PracticeInfo;
  extra: Record<string, unknown>;
};

export async function finishPractice(
  deps: PracticeDeps,
  practice: Practice,
  options: FinishOptions = {},
): Promise<PracticeResult> {
  const kidId = practice.id;
  const { info } = practice;
  const runs = practice.answered;
  const right = runs.filter(rightFirstTry).length;
  const result: PracticeResult = {
    right,
    total: runs.length,
    stars: practice.stars,
    info: { ...info },
    extra: { ...practice.extra },
  };
  const [book, goals, content] = await Promise.all([
    deps.topics.read(kidId),
    deps.goals.load(kidId),
    deps.record.read(kidId),
  ]);
  const topics = book.list();
  const subject = content.subjects.find((s) => s.id === info.subjectId);
  const goal = info.goalId ? goals.goal(info.goalId) : undefined;
  const goalId = goal?.isActive && goal.subject === info.subjectId ? goal.id : undefined;
  const topicId =
    info.topicIds.length === 1 && topics.some((t) => t.id === info.topicIds[0] && t.subject === info.subjectId)
      ? info.topicIds[0]
      : undefined;
  const step = info.stepId && !options.recovered ? goals.step(info.stepId) : undefined;
  const ticks = !!step && (info.kind === 'ibis' || (practice.complete && ALONE_KINDS.includes(step.state.kind)));
  const stepId = info.kind === 'ibis' ? info.stepId : ticks ? step!.id : undefined;
  const session = practice.toSession(deps.clock.now(), { summary: options.summary, stepId, goalId, topicId });
  if (session) {
    await deps.record.saveSession(kidId, session);
    const progress = await deps.progress.load(kidId);
    progress.record(session, deps.clock.today());
    result.profile = progress.state as Profile;
    const words = session.tasks.filter((t) => t.wordId);
    if (words.length) {
      let cards = content.cards;
      for (const t of words) cards = cardAfter(cards, t.wordId!, t.correct, deps.clock.today());
      await deps.record.writeCards(kidId, cards);
    }
    const wanted = info.kind === 'alone' ? practice.levelChange : options.level;
    if (subject && wanted !== undefined) {
      const level = subjectLevelAfter(subject.level, wanted);
      if (level !== subject.level) (await deps.subjects.load(kidId)).setLevel(subject.id, level);
    }
  }
  if (ticks && step) {
    step.update({ status: 'done', result: { right, total: runs.length } }, deps.clock.now());
    goals.finishIfDone(step.goalId);
  }
  const covers = scopeText(
    topics,
    goals.goals.map((g) => g.state),
    { goalId, topicId },
  );
  practice.finish(subject ? { subjectName: subject.name, covers } : undefined, options.recovered);
  return result;
}

export async function finishOpenPractice(deps: PracticeDeps, kidId: string, kind: PracticeKind): Promise<boolean> {
  const before = await deps.practices.load(kidId, kind);
  if (!before || before.isDone) return false;
  await finishPractice(deps, before);
  return true;
}
