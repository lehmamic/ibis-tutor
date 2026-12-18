import type { AdultNote } from '../../domain/practice/types.ts';
import type { RecordSuggestion } from '../../domain/records/suggestions.ts';
import type { IPracticeEpisode } from '../abstractions/IIbisSessions.ts';
import { finishPractice } from '../practice/finishPractice.ts';
import { suggestionsAtFinish } from '../records/suggestionsAtFinish.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { practiceView } from './practiceView.ts';
import { ownPractice } from './runningPractice.ts';

export type IbisFinish = { summary?: string; adultNote?: AdultNote };

export async function finishIbisPractice(
  deps: IbisDeps,
  kidId: string,
  episode: IPracticeEpisode,
  { summary, adultNote }: IbisFinish,
): Promise<RecordSuggestion[]> {
  const practice = await ownPractice(deps, kidId, episode);
  // Why: no practice means a newer one took its place and finished this one: nothing more to save.
  if (!practice) {
    await deps.afterCommit.run(kidId, () => episode.finished({ summary: summary ?? '', right: 0, total: 0 }));
    return [];
  }
  const suggestions = await suggestionsAtFinish(deps, kidId, practice);
  const result = await finishPractice(deps, practice, { summary, adultNote });
  const subject = (await deps.subjects.read(kidId)).byId(practice.info.subjectId ?? undefined);
  const view = practiceView(practice, subject, { summary });
  await deps.afterCommit.run(kidId, () =>
    episode.finished({ summary: summary ?? '', right: result.right, total: result.total, view, suggestions }),
  );
  return suggestions;
}
