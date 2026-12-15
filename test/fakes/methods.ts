import { FlashcardBox } from '../../src/main/domain/methods/FlashcardBox.ts';
import type { LearningMethod } from '../../src/main/domain/methods/LearningMethod.ts';
import { MethodToolbox } from '../../src/main/domain/methods/MethodToolbox.ts';
import { daysBetween } from '../../src/shared/contracts/dates.ts';

// Why another rule on purpose: it shows that a method decides alone what comes next and what counts as progress.
export const sampleMethod: LearningMethod = {
  id: 'last-first',
  name: 'Letztes zuerst',
  next: (items, states, { count }) =>
    [...items]
      .reverse()
      .filter((i) => !states[i.id]?.streak)
      .slice(0, count)
      .map((i) => ({ id: i.id, reason: 'never practised' })),
  afterAnswer: (_state, { correct, today }) => ({ box: 1, streak: correct ? 1 : 0, last: today }),
  summary: (items, states) => {
    const practised = items.filter((i) => states[i.id]);
    const secure = practised.filter((i) => states[i.id].streak).length;
    return { total: items.length, practised: practised.length, due: practised.length - secure, secure, dueSecure: 0 };
  },
};

export const testMethods = new MethodToolbox([new FlashcardBox(daysBetween), sampleMethod]);
