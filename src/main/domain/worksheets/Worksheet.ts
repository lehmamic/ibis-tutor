import { needsCheck, type SubjectRef } from '../content/mathContent.ts';
import { shuffleChoices } from '../content/shuffleChoices.ts';
import type { Task } from '../content/types.ts';
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { Session, SessionTask } from '../kids/types.ts';
import { checkNumber, type CheckResult, checkWord, simplify } from '../practice/checkAnswer.ts';
import { ANSWER_LENGTH, checkTaskAnswer } from '../practice/checkTaskAnswer.ts';
import { cleanDiagnosis, labelText } from '../practice/mathLabels.ts';
import type { Diagnosis } from '../practice/types.ts';
import { answerStars } from '../progress/rewards.ts';
import type { WorksheetChecked, WorksheetCheckFailed, WorksheetDiagnosed, WorksheetMade } from './events.ts';
import type { WorksheetItemResult, WorksheetRecord } from './types.ts';

export const SHEET_TASKS = { min: 4, max: 60 } as const;
export const SHEET_TITLE_LENGTH = 80;
export const READ_LENGTH = 120;
export const WORK_LENGTH = 300;
// Why a cut: an event holds only EVENT_TEXT_CHARS characters.
export const TOLD_MISTAKES = 5;
export const SHEET_FOCUS = { items: 10, length: 60 } as const;
export const SHEET_PHOTOS = 4;

export const scansOf = (sheet: Pick<WorksheetRecord, 'scans'>): string[] =>
  Array.isArray(sheet.scans) ? sheet.scans.filter((s) => typeof s === 'string' && s) : [];

// Why no I, O, 0, 1: they look alike in handwriting.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function freeCode(used: ReadonlySet<string>, random: () => number = Math.random): string {
  for (let i = 0; i < 1000; i++) {
    const code = Array.from({ length: 3 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
    if (!used.has(code)) return code;
  }
  throw new Error('No free worksheet code');
}

const baseId = (t: Task) => t.id.replace(/~w\d+$/, '');

function readText(value: unknown, task: Task | undefined): string {
  if (task?.kind !== 'representation')
    return String(value ?? '')
      .trim()
      .slice(0, READ_LENGTH);
  const text = value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
  return text.trim().slice(0, ANSWER_LENGTH);
}

function workOf(raw: unknown): { work?: string } {
  const { work } = (raw ?? {}) as { work?: unknown };
  const text = typeof work === 'string' ? work.trim().slice(0, WORK_LENGTH) : '';
  return text ? { work: text } : {};
}

export type SheetMistakeFound = { n: number; diagnosis: Diagnosis };

export type WrongItem = { task: Task; item: WorksheetItemResult };

export function mathMistakes(sheet: Readonly<WorksheetRecord>, subject: SubjectRef): WrongItem[] {
  return (sheet.check ?? []).flatMap((item) => {
    const task = sheet.tasks[item.n - 1];
    const wrong = item.correct === false && item.read !== '';
    return task && !task.wordId && wrong && needsCheck(subject, task.kind) ? [{ task, item }] : [];
  });
}

function judge(t: Task, read: string): CheckResult {
  if (t.kind === 'representation') return checkTaskAnswer(t, read);
  if (t.kind === 'choice') return { ok: simplify(read) === simplify(t.solutions[0]) };
  if (t.kind === 'number') return checkNumber(read, t.solutions[0]);
  return checkWord(read, t.solutions, { subject: t.subject, strict: t.strict });
}

export type CheckCount = { right: number; total: number; unsure: number[] };

export type SheetCheck = CheckCount & { title: string };

export const checkTitle = (code: string, { right, total, unsure }: CheckCount): string =>
  `Blatt ${code}: ${right} von ${total} richtig${unsure.length ? `, ${unsure.length} unklar` : ''}`;

export function checkCount(items: Pick<WorksheetItemResult, 'n' | 'correct'>[]): CheckCount {
  const counted = items.filter((i) => i.correct !== null);
  return {
    right: counted.filter((i) => i.correct).length,
    total: counted.length,
    unsure: items.filter((i) => i.correct === null).map((i) => i.n),
  };
}

function clippedFocus(focus: readonly string[] | undefined): string[] {
  return (focus ?? [])
    .map((f) => f.trim())
    .filter(Boolean)
    .map((f) => f.slice(0, SHEET_FOCUS.length))
    .slice(0, SHEET_FOCUS.items);
}

function clipped(sheet: Omit<WorksheetRecord, 'status'>): Omit<WorksheetRecord, 'status'> {
  const { focus, ...rest } = sheet;
  const items = clippedFocus(focus);
  return { ...rest, title: sheet.title.trim().slice(0, SHEET_TITLE_LENGTH), ...(items.length ? { focus: items } : {}) };
}

export const isOpenSheet = (sheet: { status: string }): boolean => sheet.status !== 'checked';

export class Worksheet extends Entity {
  #sheet: WorksheetRecord;

  private constructor(kidId: string, sheet: WorksheetRecord) {
    super(kidId);
    this.#sheet = sheet;
  }

  static restore(kidId: string, sheet: WorksheetRecord): Worksheet {
    return new Worksheet(kidId, sheet);
  }

  static create(kidId: string, given: Omit<WorksheetRecord, 'status'>, random: () => number = Math.random): Worksheet {
    const sheet = clipped(given);
    const n = sheet.tasks.length;
    if (n < SHEET_TASKS.min || n > SHEET_TASKS.max)
      throw new Error(`A worksheet has ${SHEET_TASKS.min} to ${SHEET_TASKS.max} tasks (now ${n}).`);
    const tasks = sheet.tasks.map((t) => shuffleChoices(t, random));
    const made = new Worksheet(kidId, { ...sheet, tasks, status: 'created' });
    const event: WorksheetMade = {
      type: 'WorksheetMade',
      sheetId: sheet.id,
      code: sheet.code,
      title: sheet.title,
      ...(sheet.stepId ? { stepId: sheet.stepId } : {}),
    };
    made.raise(event);
    return made;
  }

  get state(): Readonly<WorksheetRecord> {
    return this.#sheet;
  }

  get isChecked(): boolean {
    return this.#sheet.status === 'checked';
  }

  giveBack(scans: readonly string[]): void {
    const s = this.#sheet;
    if (s.status !== 'created')
      throw new KidError(
        s.status === 'checked' ? 'Dieses Blatt ist schon geprüft.' : 'Ibis prüft dieses Blatt gerade.',
      );
    if (!scans.length || scans.length > SHEET_PHOTOS)
      throw new Error(`A returned sheet has 1 to ${SHEET_PHOTOS} photos (now ${scans.length}).`);
    s.scans = [...scans];
    s.status = 'returned';
  }

  // Why: Claude's answer is never trusted blindly; what it was not sure about stays unsure (null) and Ibis asks.
  read(answer: unknown): WorksheetItemResult[] {
    const sheet = this.#sheet;
    const a = (answer && typeof answer === 'object' ? answer : {}) as { code?: unknown; items?: unknown };
    if (a.code && String(a.code).trim().toUpperCase() !== sheet.code)
      throw new KidError(`Das Foto passt nicht zu Blatt ${sheet.code}.`);
    const out = new Map<number, WorksheetItemResult>();
    for (const raw of Array.isArray(a.items) ? a.items : []) {
      const n = Number((raw as { n?: unknown })?.n);
      if (!Number.isInteger(n) || n < 1 || n > sheet.tasks.length || out.has(n)) continue;
      const read = readText((raw as { read?: unknown }).read, sheet.tasks[n - 1]);
      const seen = { n, read, ...workOf(raw) };
      const unsure = (raw as { unsure?: unknown }).unsure === true;
      if (unsure) {
        out.set(n, { ...seen, correct: null });
        continue;
      }
      if (!read) {
        out.set(n, { ...seen, correct: false, tag: 'leer' });
        continue;
      }
      const r = judge(sheet.tasks[n - 1], read);
      out.set(n, { ...seen, correct: r.ok, ...(r.tag ? { tag: r.tag } : {}), ...(r.note ? { note: r.note } : {}) });
    }
    if (!out.size)
      throw new KidError(
        'Auf dem Foto konnte Ibis keine Antworten lesen. Mach bitte ein schärferes Foto vom ganzen Blatt.',
      );
    // Why not dropped: Ibis asks the kid about a task number Claude did not report.
    for (let n = 1; n <= sheet.tasks.length; n++) if (!out.has(n)) out.set(n, { n, read: '', correct: null });
    return [...out.values()].sort((x, y) => x.n - y.n);
  }

  checkFailed(error: string): void {
    const s = this.#sheet;
    if (s.status === 'checked') return;
    s.status = 'created';
    delete s.scans;
    const event: WorksheetCheckFailed = { type: 'WorksheetCheckFailed', sheetId: s.id, code: s.code, error };
    this.raise(event);
  }

  doesStep(step: { id: string; goalId?: string }): void {
    this.#sheet.stepId = step.id;
    this.#sheet.goalId ??= step.goalId;
  }

  session(items: WorksheetItemResult[], date: string, topicId: string | undefined): Session {
    const s = this.#sheet;
    const tasks = items.filter((i) => i.correct !== null).map((i) => this.#sessionTask(i.n, !!i.correct, i.tag));
    const right = tasks.filter((t) => t.correct).length;
    return {
      subject: s.subject,
      mode: s.test ? 'practiceTest' : 'worksheet',
      date,
      total: tasks.length,
      correct: right,
      stars: right * answerStars(1),
      tasks,
      worksheetId: s.id,
      ...(topicId ? { topicId } : {}),
      ...(s.goalId ? { goalId: s.goalId } : {}),
      ...(s.stepId ? { stepId: s.stepId } : {}),
    };
  }

  recordCheck(items: WorksheetItemResult[], sessionFile: string, step?: { id: string; title: string }): SheetCheck {
    const s = this.#sheet;
    const { right, total, unsure } = checkCount(items);
    const formNotes = items.flatMap((i) => (i.correct && i.note ? [{ n: i.n, note: i.note }] : []));
    Object.assign(s, { status: 'checked', check: items, sessionFile });
    const event: WorksheetChecked = {
      type: 'WorksheetChecked',
      sheetId: s.id,
      code: s.code,
      right,
      total,
      unsure,
      ...(formNotes.length ? { formNotes } : {}),
      ...(step ? { step } : {}),
    };
    this.raise(event);
    return { right, total, unsure, title: checkTitle(s.code, { right, total, unsure }) };
  }

  diagnose(answer: unknown, subject: SubjectRef): SheetMistakeFound[] {
    const s = this.#sheet;
    if (s.status !== 'checked' || s.diagnosed) return [];
    const given = (answer && typeof answer === 'object' ? answer : {}) as { items?: unknown };
    const raw = (Array.isArray(given.items) ? given.items : []) as ({ n?: unknown } | null)[];
    const found = mathMistakes(s, subject).flatMap(({ item }) => {
      const diagnosis = cleanDiagnosis(raw.find((x) => Number(x?.n) === item.n));
      if (!diagnosis) return [];
      item.diagnosis = diagnosis;
      item.tag = labelText(diagnosis.label) ?? item.tag;
      return [{ n: item.n, diagnosis }];
    });
    s.diagnosed = true;
    if (found.length) {
      const event: WorksheetDiagnosed = {
        type: 'WorksheetDiagnosed',
        sheetId: s.id,
        code: s.code,
        found: found.slice(0, TOLD_MISTAKES).map((f) => ({ n: f.n, label: f.diagnosis.label })),
      };
      this.raise(event);
    }
    return found;
  }

  clarify(n: number, correct: boolean): SessionTask {
    const s = this.#sheet;
    if (s.status !== 'checked') throw new Error('Unknown or unchecked worksheet: ' + s.id);
    const item = s.check?.find((i) => i.n === n);
    if (!item || item.correct !== null) throw new Error(`Task ${n} is not unsure.`);
    item.correct = correct;
    return this.#sessionTask(n, correct);
  }

  #sessionTask(n: number, correct: boolean, tag?: string): SessionTask {
    const t = this.#sheet.tasks[n - 1];
    return {
      topic: t.topic,
      level: t.level,
      correct,
      attempts: 1,
      tag: correct ? tag : tag || t.topic,
      ...(t.wordId ? { wordId: t.wordId } : { taskId: baseId(t) }),
      n,
    };
  }

  toFile(): WorksheetRecord {
    return this.#sheet;
  }
}
