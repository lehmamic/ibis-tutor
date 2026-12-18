import { z } from 'zod';

import type { SheetFeedbackView } from '../../../../shared/views/worksheets.ts';
import { canonical } from '../../../domain/topics/Topic.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { filledText, kidId, requiredText } from '../../schemas.ts';
import { sheetFeedbackView } from '../sheetFeedbackView.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';

const schema = z.object({ kidId, subjectId: requiredText(20), topicId: filledText(60) });
type Input = z.output<typeof schema>;

export const ListSheetFeedbackQuery = defineQuery<SheetFeedbackView[]>()('ListSheetFeedback', schema);

// Why without a topic only the rest: the subject page shows what no topic page shows, nothing appears twice.
export class ListSheetFeedbackQueryHandler implements RequestHandler<Input, SheetFeedbackView[]> {
  private readonly deps: Pick<WorksheetDeps, 'notes' | 'topics'>;

  constructor(deps: Pick<WorksheetDeps, 'notes' | 'topics'>) {
    this.deps = deps;
  }

  async handle({ kidId, subjectId, topicId }: Input): Promise<SheetFeedbackView[]> {
    const [notes, book] = await Promise.all([this.deps.notes.read(kidId), this.deps.topics.read(kidId)]);
    const topics = book.list();
    const asked = canonical(topics, topicId)?.id;
    return notes
      .list(subjectId)
      .flatMap((note) => sheetFeedbackView(note, topics))
      .filter((f) => f.topicId === asked)
      .reverse();
  }
}
