import type { Note, NoteFeedback } from '../../src/main/domain/workspace/types.ts';

export const STEP_QUESTION = 'Von 6.4 bis 7.12 sind es 6 gleich grosse Schritte. Wie gross ist ein Schritt?';
export const STEP_WAY = 'Schrittgrösse immer mit dem graphischen Meter zeigen';

export const feedbackNote = (
  over: Partial<Note> = {},
  feedback: Partial<NoteFeedback> = {},
): Note & { feedback: NoteFeedback } => ({
  id: 'note-1',
  subject: 'fr',
  text: STEP_WAY,
  by: 'kid',
  created: '2026-12-07T10:00:00.000Z',
  updated: '2026-12-07T10:00:00.000Z',
  ...over,
  feedback: { reason: 'otherWay', sheetId: 'ws-1', code: 'A2B', ...feedback },
});
