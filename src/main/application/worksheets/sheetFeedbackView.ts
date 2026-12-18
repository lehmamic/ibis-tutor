import type { SheetFeedbackView } from '../../../shared/views/worksheets.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import { FEEDBACK_LABELS, ownWords } from '../../domain/workspace/sheetFeedback.ts';
import { type Note, SHEET_FEEDBACK_REASONS } from '../../domain/workspace/types.ts';

export const FEEDBACK_CHOICES = SHEET_FEEDBACK_REASONS.map((reason) => ({ reason, label: FEEDBACK_LABELS[reason] }));

export function sheetFeedbackView(note: Note, topics: readonly TopicProps[]): SheetFeedbackView[] {
  const { feedback } = note;
  if (!feedback) return [];
  const topic = canonical(topics, note.topicId);
  return [
    {
      id: note.id,
      reason: feedback.reason,
      label: FEEDBACK_LABELS[feedback.reason],
      text: ownWords(note.text, feedback),
      code: feedback.code,
      sheetId: feedback.sheetId,
      ...(feedback.n ? { n: feedback.n } : {}),
      ...(feedback.question ? { question: feedback.question } : {}),
      ...(feedback.photo ? { photo: true as const } : {}),
      ...(topic ? { topicId: topic.id } : {}),
      canChange: note.by === 'kid',
      created: note.created,
    },
  ];
}
