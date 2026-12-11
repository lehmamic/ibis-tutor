import { z } from 'zod';

import type { IbisFormAnswer, PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { TopicLevel } from '../../../shared/views/goals.ts';
import { ANSWER_LENGTH } from '../../domain/practice/checkTaskAnswer.ts';
import { text } from '../schemas.ts';

export const page = text(20).transform((p) => p || 'today');

const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const clip = (v: unknown, n: number) =>
  String(v ?? '')
    .trim()
    .slice(0, n);

export const formAnswer = z.unknown().transform((v, ctx): IbisFormAnswer => {
  const a = object(v);
  if (a.kind === 'days' && a.days && typeof a.days === 'object')
    return {
      kind: 'days',
      days: Object.fromEntries(
        Object.entries(object(a.days))
          .slice(0, 31)
          .map(([d, m]) => [clip(d, 10), Number(m)]),
      ),
    };
  if (a.kind === 'topics' && a.levels && typeof a.levels === 'object')
    return {
      kind: 'topics',
      goalId: clip(a.goalId, 60),
      levels: Object.fromEntries(
        Object.entries(object(a.levels))
          .slice(0, 20)
          .map(([t, l]) => [clip(t, 120), clip(l, 10) as TopicLevel]),
      ),
    };
  if (a.kind === 'mission' && (a.choice === 'yes' || a.choice === 'later'))
    return { kind: 'mission', choice: a.choice };
  ctx.addIssue({ code: 'custom', message: 'Invalid form' });
  return z.NEVER;
});

export const practiceStart = z.unknown().transform((v): PracticeStart => {
  const s = object(v);
  return {
    subjectId: s.subjectId ? clip(s.subjectId, 20) : undefined,
    stepId: s.stepId ? clip(s.stepId, 60) : undefined,
    topicId: s.topicId ? clip(s.topicId, 60) : undefined,
    goalId: s.goalId ? clip(s.goalId, 60) : undefined,
    mode: s.mode === 'test' ? 'test' : 'learn',
    wholeSubject: s.wholeSubject === true,
  };
});

export const tutorAction = z.unknown().transform((v, ctx): TutorAction => {
  const a = object(v);
  if (a.type === 'answer') {
    const shownId = clip(a.shownId, 60);
    return { type: 'answer', text: clip(a.text, ANSWER_LENGTH), ...(shownId ? { shownId } : {}) };
  }
  if (a.type === 'message') return { type: 'message', text: clip(a.text, 300) };
  if (a.type === 'help' || a.type === 'next' || a.type === 'stop') return { type: a.type };
  ctx.addIssue({ code: 'custom', message: 'Unknown action' });
  return z.NEVER;
});
