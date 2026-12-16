import type { TopicStateView } from '../../../shared/views/topicStats.ts';
import type { TopicState } from '../methods/topicState.ts';

export const topicStateView = (s: TopicState): TopicStateView => ({
  method: s.method,
  phase: s.phase,
  phaseLabel: s.label,
  total: s.total,
  practised: s.practised,
  neverPractised: s.neverPractised,
  inProgress: s.inProgress,
  secure: s.secure,
  due: s.due,
  dueSecure: s.dueSecure,
  ...(s.boxes ? { boxes: s.boxes } : {}),
  ...(s.selfRating
    ? {
        selfRating: {
          level: s.selfRating.level,
          date: s.selfRating.date,
          ...(s.selfRating.fits === undefined ? {} : { fits: s.selfRating.fits }),
        },
      }
    : {}),
});
