export type PracticeStart = { subjectId?: string; stepId?: string; goalId?: string; topicId?: string };
export type RepeatStart = PracticeStart & { wholeSubject?: boolean };

export const repeatStart = (p: PracticeStart & { topicIds?: string[]; again?: RepeatStart }): RepeatStart => {
  if (p.again) return p.again;
  // Why both: older versions saved no `again`, and a saved practice has topicIds instead of a topicId.
  const topicId = p.topicId ?? (p.topicIds?.length === 1 ? p.topicIds[0] : undefined);
  return p.stepId
    ? { stepId: p.stepId }
    : topicId
      ? { topicId }
      : p.goalId
        ? { goalId: p.goalId }
        : p.subjectId
          ? { subjectId: p.subjectId }
          : {};
};
