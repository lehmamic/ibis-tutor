// Why a version without a change of data: notes get the optional fields topicId and feedback and the author kid,
// diagnoses get kidText; old files stay valid, but an older app would treat the kid's feedback as Ibis' own notes.

import type { Migration } from './runner.ts';

export const sheetFeedback: Migration = {
  version: 25,
  name: 'worksheet feedback in the notes (topicId, feedback, kidText); old files stay as they are',
  run: () => Promise.resolve(),
};
