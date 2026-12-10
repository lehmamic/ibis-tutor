import { addDays, toDate, WEEKDAYS } from '../../../shared/contracts/dates.ts';
import type { IbisForm, MissionChoice } from '../../../shared/views/ibis.ts';
import type { DayMinutes } from '../../domain/goals/DayTimes.ts';
import type { TopicLevel } from '../../domain/goals/types.ts';
import { goalLevels, practiceScope } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { TopicLevels } from '../goals/topicLevels.ts';
import type { IbisDeps } from './IbisDeps.ts';

export type DaysForm = Extract<IbisForm, { kind: 'days' }>;
export type TopicsForm = Extract<IbisForm, { kind: 'topics' }>;
export type MissionForm = Extract<IbisForm, { kind: 'mission' }>;

export const FORM_SHOWN = "The form is shown. Wait for the kid's answer (it comes as a [kid] (form) message).";

const MAX_FORM_DAYS = 14;
const DAYS_AHEAD = 6;
const DEFAULT_MAX_MINUTES = 30;
const LEVEL_NAMES: Record<TopicLevel, string> = { known: 'kann ich', unsure: 'unsicher', new: 'neu' };

const unknownGoal = (goalId: string) => new Error('Unknown or finished goal: ' + goalId);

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
  const last =
    input.to && /^\d{4}-\d{2}-\d{2}$/.test(input.to)
      ? input.to
      : target
        ? addDays(target, -1)
        : addDays(now, DAYS_AHEAD);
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

export async function topicsForm(deps: IbisDeps, kidId: string, goalId: string): Promise<TopicsForm> {
  const [book, topicBook] = await Promise.all([deps.goals.read(kidId), deps.topics.read(kidId)]);
  const goal = book.goal(goalId);
  if (!goal?.isActive) throw unknownGoal(goalId);
  const topics = topicBook.list();
  const state = goal.state;
  // Why: older goals have no topicIds, only free lines.
  const items = state.topicIds?.length
    ? practiceScope(topics, undefined, state).map((id) => ({
        topic: id,
        label: topics.find((t) => t.id === id)!.name,
      }))
    : state.topics.map((t) => ({ topic: t }));
  if (!items.length)
    throw new Error(
      'This goal has no topics yet. Ask the kid which topics come in the exam and save them with update_goal (topicIds from get_overview) first.',
    );
  const levels = goalLevels(topics, state);
  return { kind: 'topics', goalId: goal.id, topics: items.map((t) => ({ ...t, level: levels[t.topic] })) };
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

export function topicsReply(form: TopicsForm, saved: TopicLevels, all: readonly TopicProps[]): FormReply {
  // Why: a key merged meanwhile is saved under the topic it went into (rateTopicLevels), so it is looked up the same way.
  const rated = form.topics
    .map((t) => ({ t, key: canonical(all, t.topic)?.id ?? t.topic }))
    .filter(({ key }) => saved[key])
    .map(({ t, key }) => ({ key, name: t.label ?? t.topic, level: LEVEL_NAMES[saved[key]] }));
  return {
    text: 'Stoff: ' + rated.map((t) => `${t.name}${t.name !== t.key ? ` (${t.key})` : ''}: ${t.level}`).join('; '),
    shown: rated.map((t) => `${t.name}: ${t.level}`).join(' · '),
  };
}

export function missionReply(form: MissionForm, choice: MissionChoice): FormReply {
  return choice === 'yes'
    ? { text: `Mission for ${form.subjectId}: yes, it is saved.`, shown: 'Ja, so passt es.' }
    : { text: `Mission for ${form.subjectId}: later. Nothing is saved; ask again another time.`, shown: 'Später' };
}
