import { practisedAlone } from '../../domain/goals/stepRules.ts';
import type { Profile } from '../../domain/kids/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { rightFirstTry } from '../../domain/practice/Practice.ts';
import type { AdultNote, PracticeInfo, PracticeKind } from '../../domain/practice/types.ts';
import { subjectLevelAfter } from '../../domain/progress/level.ts';
import { scopeText } from '../topics/scopeText.ts';
import type { PracticeDeps } from './PracticeDeps.ts';

export type FinishOptions = {
  summary?: string;
  level?: number;
  adultNote?: AdultNote;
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

function filledNote(note: AdultNote | undefined): AdultNote | undefined {
  const filled = Object.entries(note ?? {}).filter(([, text]) => text);
  return filled.length ? Object.fromEntries(filled) : undefined;
}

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
  const ticks = !!step && (info.kind === 'ibis' || (practice.complete && practisedAlone(step.state.kind)));
  const stepId = info.kind === 'ibis' ? info.stepId : ticks ? step!.id : undefined;
  const session = practice.toSession(deps.clock.now(), {
    summary: options.summary,
    adultNote: filledNote(options.adultNote),
    stepId,
    goalId,
    topicId,
  });
  const { sessionId } = practice;
  if (session) {
    deps.sessions.add(kidId, session, sessionId);
    const progress = await deps.progress.load(kidId);
    progress.record(session, deps.clock.today(), sessionId);
    result.profile = progress.state as Profile;
    const words = session.tasks.flatMap((t) => (t.wordId ? [{ wordId: t.wordId, correct: t.correct }] : []));
    if (words.length) {
      const deck = await deps.flashcards.load(kidId);
      if (sessionId === undefined) for (const w of words) deck.answer(w.wordId, w.correct, deps.clock.today());
      else deck.answerSession(sessionId, words, deps.clock.today());
    }
    const wanted = info.kind === 'alone' ? practice.levelChange : options.level;
    if (subject && wanted !== undefined) await moveLevel(deps, kidId, subject.id, wanted, sessionId);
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

async function moveLevel(
  deps: PracticeDeps,
  kidId: string,
  subjectId: string,
  wanted: number,
  sessionId: string | undefined,
): Promise<void> {
  const subjects = await deps.subjects.load(kidId);
  const current = subjects.byId(subjectId);
  if (!current || (sessionId !== undefined && subjects.levelMovedBy(subjectId, sessionId))) return;
  const level = subjectLevelAfter(current.level, wanted);
  if (level !== current.level) subjects.setLevel(subjectId, level, sessionId);
}

export async function finishOpenPractice(deps: PracticeDeps, kidId: string, kind: PracticeKind): Promise<boolean> {
  const before = await deps.practices.load(kidId, kind);
  if (!before || before.isDone) return false;
  await finishPractice(deps, before);
  return true;
}
