import type { PlanStepProps } from '../goals/types.ts';
import { type PracticeAmounts, roundSize } from '../practice/amounts.ts';
import { SHEET_TASKS } from './Worksheet.ts';

export const TASKS_PER_PAGE = 15;
export const TEST_MINUTES = 20;

export const testMinutes = (minutes: number | undefined): number => minutes || TEST_MINUTES;

export type SheetAsked = { test?: boolean; minutes?: number };

export const sheetAsked = (step: Pick<PlanStepProps, 'kind' | 'minutes'> | undefined, asked: SheetAsked) => ({
  test: asked.test ?? step?.kind === 'practiceTest',
  minutes: asked.minutes ?? step?.minutes,
});

// Why a test sheet follows its minutes: a practice test copies the real exam, which has a fixed time.
export function sheetSize(amounts: PracticeAmounts, { test, minutes }: SheetAsked): number {
  const size = test && minutes ? roundSize(amounts, minutes, 'task') : amounts.pagesPerSheet * TASKS_PER_PAGE;
  return Math.min(SHEET_TASKS.max, Math.max(SHEET_TASKS.min, size));
}
