import { z } from 'zod';

import type {
  SheetItemState,
  SheetNextView,
  WorksheetMistake,
  WorksheetResultItem,
  WorksheetResultView,
} from '../../../../shared/views/worksheets.ts';
import { KidError } from '../../../domain/KidError.ts';
import { kidDiagnosis, labelText } from '../../../domain/practice/mathLabels.ts';
import { inTopics, practiceScope } from '../../../domain/topics/scope.ts';
import type { TopicProps } from '../../../domain/topics/types.ts';
import { sheetSummary } from '../../../domain/worksheets/sheetResult.ts';
import { sheetContent, sheetTaskTopics } from '../../../domain/worksheets/sheetTopic.ts';
import type { WorksheetItemResult, WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { mathMistakes, scansOf, SHEET_SCANS_MAX } from '../../../domain/worksheets/Worksheet.ts';
import { type SchoolWayOf, schoolWayOf } from '../../../domain/workspace/schoolWays.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { loadTopicBlocks } from '../../methods/topicBlocks.ts';
import { kidId } from '../../schemas.ts';
import { plainQuestion } from '../plainQuestion.ts';
import { FEEDBACK_CHOICES, sheetFeedbackView } from '../sheetFeedbackView.ts';
import { SHEET_ID } from '../sheetSchemas.ts';
import type { WorksheetDeps } from '../WorksheetDeps.ts';
import { figureOf } from '../worksheetView.ts';

const schema = z.object({ kidId, sheetId: SHEET_ID });
type Input = z.output<typeof schema>;

export const GetWorksheetResultQuery = defineQuery<WorksheetResultView>()('GetWorksheetResult', schema);

const stateOf = (item: WorksheetItemResult): SheetItemState =>
  item.missing ? 'missing' : item.correct === null ? 'unsure' : item.correct ? 'right' : 'wrong';

function mistakeOf({ read, tag, diagnosis }: WorksheetItemResult): WorksheetMistake {
  if (!read) return { text: 'Nicht gelöst' };
  return {
    text: (diagnosis && kidDiagnosis(diagnosis)) ?? tag ?? '',
    ...(diagnosis ? { step: diagnosis.step } : {}),
    ...(diagnosis?.correction ? { correction: diagnosis.correction } : {}),
  };
}

// Why no solution for an open task: the kid types what is on the sheet first, without seeing the answer.
function itemView(sheet: WorksheetRecord, item: WorksheetItemResult, schoolWay: SchoolWayOf): WorksheetResultItem {
  const task = sheet.tasks[item.n - 1];
  const state = stateOf(item);
  const way = task && schoolWay(task.wordId ?? task.id);
  const open = state === 'unsure' || state === 'missing';
  return {
    n: item.n,
    question: task ? plainQuestion(task) : '',
    read: item.read,
    state,
    ...(!open && task ? { solution: task.solutions[0] } : {}),
    ...(item.note ? { note: item.note } : {}),
    ...(state === 'wrong' ? { mistake: mistakeOf(item) } : {}),
    ...(!open && way ? { schoolWay: way } : {}),
    figure: !!task && figureOf(task).kind !== 'none',
  };
}

type Deps = Pick<
  WorksheetDeps,
  'worksheets' | 'files' | 'subjects' | 'topics' | 'content' | 'goals' | 'notes' | 'jobs' | 'sessions'
>;

export class GetWorksheetResultQueryHandler implements RequestHandler<Input, WorksheetResultView> {
  private readonly deps: Deps;

  constructor(deps: Deps) {
    this.deps = deps;
  }

  async handle({ kidId, sheetId }: Input): Promise<WorksheetResultView> {
    const sheet = await this.deps.worksheets.read(kidId, sheetId);
    if (sheet?.status !== 'checked') throw new KidError('Dieses Blatt ist noch nicht geprüft.');
    const [subjects, book, content, goals, notes, jobs] = await Promise.all([
      this.deps.subjects.read(kidId),
      this.deps.topics.read(kidId),
      this.deps.content.read(kidId),
      this.deps.goals.read(kidId),
      this.deps.notes.read(kidId),
      this.deps.jobs.readAll(kidId),
    ]);
    const topics = book.list();
    const topicIds = sheetTaskTopics(sheet, sheetContent(content));
    const checking = jobs.some(
      (j) => j.kind === 'worksheet-check' && j.worksheetId === sheet.id && j.status === 'running',
    );
    const undiagnosed =
      !sheet.diagnosed && mathMistakes(sheet, subjects.byId(sheet.subject) ?? { id: sheet.subject }).length > 0;
    const known = notes.list();
    const schoolWay = schoolWayOf(known);
    const blocks = await loadTopicBlocks(this.deps, kidId, { topics, content, subjects: subjects.list() });
    const summary = sheetSummary(sheet);
    const scans = scansOf(sheet);
    const pictures = await Promise.all(scans.map((scan) => this.deps.files.scanPicture(kidId, scan)));
    return {
      id: sheet.id,
      code: sheet.code,
      title: sheet.title,
      test: sheet.test,
      ...summary,
      items: (sheet.check ?? []).map((item) => itemView(sheet, item, schoolWay)),
      insight: checking && undiagnosed ? 'pending' : sheet.check?.some((i) => i.diagnosis) ? 'ready' : 'none',
      blocks: blocksOf(
        sheet,
        [...blocks.values()].flatMap((b) => b.active),
      ),
      next: nextOf(sheet, goals, topics, topicIds),
      feedback: known.filter((n) => n.feedback?.sheetId === sheet.id).flatMap((n) => sheetFeedbackView(n, topics)),
      feedbackChoices: FEEDBACK_CHOICES,
      photos: pictures.map((picture, i) => ({ page: i + 1, ...(picture ? { picture } : {}) })),
      canAddPhotos: summary.missing.length > 0 && !sheet.adding?.length && scans.length < SHEET_SCANS_MAX,
    };
  }
}

function blocksOf(sheet: WorksheetRecord, active: readonly { label: string }[]): string[] {
  const found = new Set((sheet.check ?? []).map((i) => i.diagnosis && labelText(i.diagnosis.label)));
  return [...new Set(active.map((b) => b.label).filter((label) => found.has(label)))];
}

type Goals = Awaited<ReturnType<Deps['goals']['read']>>;

function nextOf(
  sheet: WorksheetRecord,
  goals: Goals,
  topics: readonly TopicProps[],
  topicIds: readonly (string | undefined)[],
): SheetNextView {
  const fits = (topicScope: string[]) => topicIds.some((id) => inTopics(topics, topicScope, id));
  const [step] = goals.steps
    .map((s) => s.state)
    .filter((s) => s.status === 'open' && s.subject === sheet.subject && s.id !== sheet.stepId)
    .filter((s) => fits(practiceScope(topics, s, goals.goal(s.goalId)?.state).topicIds))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    mistakes: (sheet.check ?? []).filter((i) => i.correct === false).length,
    ...(step ? { step: { title: step.title, date: step.date } } : {}),
  };
}
