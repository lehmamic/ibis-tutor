import { addDays, toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import type { IbisForm, MissionChoice } from '../../../shared/views/ibis.ts';
import type { DayMinutes } from '../../domain/goals/DayTimes.ts';
import { liveScope, practiceScope } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { ResolvedLimit, SelfRatingLevel, TopicProps } from '../../domain/topics/types.ts';
import { STATE_SESSIONS, topicState } from '../methods/topicState.ts';
import { answeredTopicIds, SELF_RATING_NAMES } from '../topics/selfRatings.ts';
import type { IbisDeps } from './IbisDeps.ts';

export type DaysForm = Extract<IbisForm, { kind: 'days' }>;
export type TopicsForm = Extract<IbisForm, { kind: 'topics' }>;
export type MissionForm = Extract<IbisForm, { kind: 'mission' }>;

export const FORM_SHOWN = "The form is shown. Wait for the kid's answer (it comes as a [kid] (form) message).";

const MAX_FORM_DAYS = 14;
const DAYS_AHEAD = 6;
const DEFAULT_MAX_MINUTES = 30;

const unknownGoal = (goalId?: string) => new Error('Unknown or finished goal: ' + goalId);

export async function daysForm(
  deps: IbisDeps,
  kidId: string,
  input: { goalId?: string; to?: string },
): Promise<DaysForm> {
  const [book, settings] = await Promise.all([deps.goals.read(kidId), deps.planSettings.read(kidId)]);
  const goal = input.goalId ? book.goal(input.goalId) : undefined;
  if (input.goalId && !goal?.isActive) throw unknownGoal(input.goalId);
  const now = deps.clock.today();
  const target = goal?.state.targetDate;
  const last = input.to ?? (target ? addDays(target, -1) : addDays(now, DAYS_AHEAD));
  const days: DaysForm['days'] = [];
  for (let d = now; d <= last && days.length < MAX_FORM_DAYS; d = addDays(d, 1))
    days.push({
      date: d,
      minutes: settings.dayLimits[d] ?? null,
      free: settings.freeDays.includes(toDate(d).getDay()),
    });
  if (!days.length) throw new Error('There are no days left before that date.');
  return { kind: 'days', goalId: goal?.id, max: settings.maxMinutes || DEFAULT_MAX_MINUTES, days };
}

export type SelfRatingAsk = { goalId?: string; topicIds: readonly string[] };

export type SelfRatingForm = { form?: TopicsForm; answered: string[]; diverging: string[] };

type AskedTopics = { ids: string[]; limit?: ResolvedLimit };

async function askedTopics(
  deps: IbisDeps,
  kidId: string,
  ask: SelfRatingAsk,
  topics: TopicProps[],
): Promise<AskedTopics> {
  if (ask.topicIds.length) {
    const unknown = ask.topicIds.filter((id) => !canonical(topics, id));
    if (unknown.length) throw new Error('Unknown topic ids: ' + unknown.join(', ') + '. Use ids from get_overview.');
    return { ids: liveScope(topics, [...ask.topicIds]) };
  }
  const goal = (await deps.goals.read(kidId)).goal(ask.goalId);
  if (!goal?.isActive) throw unknownGoal(ask.goalId);
  const { topicIds: ids, limit } = practiceScope(topics, undefined, goal.state);
  if (!ids.length)
    throw new Error(
      'This goal has no topics yet. Ask the kid which topics come in the exam and save them with update_goal (topicIds from get_overview) first.',
    );
  return { ids, ...(limit ? { limit } : {}) };
}

// Why a topic with answers comes back when its rating diverges: comparing the two is what the kid learns from.
export async function selfRatingForm(deps: IbisDeps, kidId: string, ask: SelfRatingAsk): Promise<SelfRatingForm> {
  const [topicBook, content, ratings, sessions] = await Promise.all([
    deps.topics.read(kidId),
    deps.record.read(kidId),
    deps.ratings.read(kidId),
    deps.sessions.recent(kidId, STATE_SESSIONS),
  ]);
  const topics = topicBook.list();
  const { ids, limit } = await askedTopics(deps, kidId, ask, topics);
  const answered = answeredTopicIds(topics, [...content.tasks, ...content.words], content.states);
  const levels = ratings.all(topics);
  const source = {
    methods: deps.methods,
    topics,
    content,
    states: content.states,
    sessions,
    ratings: levels,
    known: new Set<string>(),
    blocks: new Map(),
    today: deps.clock.today(),
  };
  const topicOf = (id: string) => topics.find((t) => t.id === id)!;
  const diverging = ids.filter(
    (id) => answered.has(id) && levels[id] && topicState(source, topicOf(id), limit).selfRating?.fits === false,
  );
  const open = ids.filter((id) => !answered.has(id) || diverging.includes(id));
  const name = (id: string) => topicOf(id).name;
  return {
    answered: ids.filter((id) => answered.has(id) && !diverging.includes(id)).map(name),
    diverging: diverging.map(name),
    ...(open.length
      ? {
          form: {
            kind: 'topics',
            topics: open.map((id) => ({ topic: id, label: name(id), level: levels[id]?.level })),
          },
        }
      : {}),
  };
}

export type FormReply = { text: string; shown: string };

const dayLabel = (date: string) =>
  `${WEEKDAYS[toDate(date).getDay()]} ${toDate(date).getDate()}.${toDate(date).getMonth() + 1}.`;

export function daysReply(form: DaysForm, answered: DayMinutes): FormReply {
  const open = form.days.filter((d) => !d.free);
  const minutes = (date: string) => answered[date] ?? form.max;
  return {
    text: 'Zeit pro Tag: ' + open.map((d) => `${d.date}: ${minutes(d.date)} min`).join(', ') + ' (other days are free)',
    shown: open
      .map((d) => `${dayLabel(d.date)} ${minutes(d.date) === 0 ? 'keine Zeit' : minutes(d.date) + ' Min.'}`)
      .join(' · '),
  };
}

export function topicsReply(
  form: TopicsForm,
  saved: Record<string, SelfRatingLevel>,
  all: readonly TopicProps[],
): FormReply {
  // Why: a key merged meanwhile is saved under the topic it went into (SelfRatings.rate), so it is looked up the same way.
  const rated = form.topics
    .map((t) => ({ t, key: canonical(all, t.topic)?.id ?? t.topic }))
    .filter(({ key }) => saved[key])
    .map(({ t, key }) => ({ key, name: t.label ?? t.topic, level: SELF_RATING_NAMES[saved[key]] }));
  return {
    text:
      "Self-rating, saved per topic with today's date: " +
      rated.map((t) => `${t.name}${t.name !== t.key ? ` (${t.key})` : ''}: ${t.level}`).join('; '),
    shown: rated.map((t) => `${t.name}: ${t.level}`).join(' · '),
  };
}

export function missionReply(form: MissionForm, choice: MissionChoice): FormReply {
  return choice === 'yes'
    ? { text: `Mission for ${form.subjectId}: yes, it is saved.`, shown: 'Ja, so passt es.' }
    : { text: `Mission for ${form.subjectId}: later. Nothing is saved; ask again another time.`, shown: 'Später' };
}
