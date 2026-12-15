import { practisedAlone } from '../../domain/goals/stepRules.ts';
import type { Profile, Session } from '../../domain/kids/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { rightFirstTry } from '../../domain/practice/Practice.ts';
import type { AdultNote, PracticeInfo, PracticeKind } from '../../domain/practice/types.ts';
import type { Reward, RewardPart } from '../../domain/progress/rewards.ts';
import { learnAndReward } from '../methods/learnAndReward.ts';
import { scopeText } from '../topics/scopeText.ts';
import type { PracticeDeps } from './PracticeDeps.ts';

export type FinishOptions = {
  summary?: string;
  adultNote?: AdultNote;
  recovered?: boolean;
};

export type PracticeResult = {
  right: number;
  total: number;
  stars: number;
  reward: RewardPart[];
  profile?: Profile;
  info: PracticeInfo;
  extra: Record<string, unknown>;
};

const isRewardPart = (p: unknown): p is RewardPart =>
  !!p &&
  typeof p === 'object' &&
  typeof (p as RewardPart).kind === 'string' &&
  Number.isFinite((p as RewardPart).count) &&
  Number.isFinite((p as RewardPart).stars);

const strings = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];

// Why: a finish that runs again keeps what the first run saved with the session; the learning it counted cannot pay twice.
const keptReward = ({ stars, reward }: Session): Reward => ({
  total: stars,
  parts: Array.isArray(reward) ? reward.filter(isRewardPart) : [],
});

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
    stars: 0,
    reward: [],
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
  const today = deps.clock.today();
  const stepsDone = ticks && step?.isOpen ? 1 : 0;
  if (ticks && step) {
    step.update({ status: 'done', result: { right, total: runs.length } }, deps.clock.now());
    goals.finishIfDone(step.goalId);
  }
  if (session) {
    const stored = sessionId === undefined ? null : await deps.sessions.ofPractice(kidId, sessionId);
    const { reward: fresh, facts } = await learnAndReward(deps, kidId, content, {
      tasks: session.tasks,
      session: sessionId,
      subject: session.subject,
      date: session.date,
      ...practice.answerCounts,
      stepsDone,
      stored: !!stored,
    });
    const counted: Session = stored
      ? stored.toFile()
      : { ...session, stars: fresh.total, reward: fresh.parts, securedTopicIds: [...(facts.securedTopics ?? [])] };
    const reward = stored ? keptReward(counted) : fresh;
    if (!stored) deps.sessions.add(kidId, counted, sessionId);
    const progress = await deps.progress.load(kidId);
    progress.record(counted, today, sessionId, {
      ...facts,
      securedTopics: [...new Set([...(facts.securedTopics ?? []), ...strings(counted.securedTopicIds)])],
      examPrepared: stepsDone > 0 && goals.isPrepared(step?.goalId, today),
    });
    result.stars = reward.total;
    result.reward = reward.parts;
    practice.rewarded(reward);
    result.profile = progress.state as Profile;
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
