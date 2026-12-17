import type { LessonApprover } from './types.ts';

export const LESSON_APPROVALS = ['review', 'direct'] as const;
export type LessonApproval = (typeof LESSON_APPROVALS)[number];

// Why a record: the compiler then demands every approver, so the list cannot fall behind the type.
const APPROVERS: Record<LessonApprover, true> = { parents: true, learner: true, app: true };
export const LESSON_APPROVERS = Object.keys(APPROVERS) as LessonApprover[];
