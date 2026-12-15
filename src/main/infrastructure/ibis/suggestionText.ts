import type { RecordSuggestion } from '../../domain/records/suggestions.ts';

// Why the talk writes them: the practice conversation's tools end with finish_session.
export const suggestionText = (suggestions: readonly RecordSuggestion[]): string =>
  suggestions.length
    ? ` The app suggests learning records (Lernprotokoll), each with its evidence: ${JSON.stringify(suggestions)}.` +
      ' Write every suggestion with a kind with add_learning_record (subjectId, topicIds [topicId], kind, itemIds, supersedes as given; title and text in plain German for the kid, evidence: the given evidence in German).' +
      ' A suggestion with reason lesson is no record: the block stays despite practice, so plan to explain it another way (another representation, a smaller step) instead of more of the same, and report a gap with note_gap if there is no source for it.'
    : '';
