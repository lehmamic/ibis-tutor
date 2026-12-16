export const LESSON_APPROVALS = ['review', 'direct'] as const;
export type LessonApproval = (typeof LESSON_APPROVALS)[number];
