import type { ReferenceBlockView, ReferenceView } from '../../../shared/views/lessons.ts';
import { currentVersion } from '../../domain/lessons/ReferenceBook.ts';
import type { ReferenceProps } from '../../domain/lessons/types.ts';
import { RuleError } from '../../domain/RuleError.ts';
import type { LessonDeps } from './LessonDeps.ts';
import { contentBlockView, loadViewContext, logUnreadable, mainSourceText } from './lessonView.ts';

export const versionGone = (): RuleError =>
  new RuleError('Diese Fassung des Spickzettels gibt es nicht.', 'Unknown version of the reference sheet.');

export async function loadReferenceView(
  deps: LessonDeps,
  kidId: string,
  sheet: ReferenceProps,
  version?: number,
): Promise<ReferenceView> {
  const shown = version === undefined ? currentVersion(sheet) : sheet.versions.find((v) => v.version === version);
  if (!shown) throw versionGone();
  const { ctx, place, unreadable } = await loadViewContext(deps, kidId, sheet.subject, sheet.topicId);
  const view: ReferenceView = {
    id: sheet.id,
    subjectId: place.subject.id,
    subject: place.subject.name,
    topicId: place.topic.id,
    topic: place.topic.name,
    title: shown.title,
    mainSource: mainSourceText(shown.mainSource),
    version: shown.version,
    latest: sheet.versions.length,
    created: shown.created,
    blocks: shown.blocks
      .map((b) => contentBlockView(b, ctx))
      .filter((b): b is ReferenceBlockView => b !== null && b.type !== 'question'),
  };
  logUnreadable(deps, kidId, sheet.id, unreadable());
  return view;
}
