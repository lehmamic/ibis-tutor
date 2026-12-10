// Worksheet.ts – A printed worksheet (worksheets/<id>.json) with exactly the tasks on it. It has 4 to 20 tasks and a
// short code. The kid gives it back as a photo once ("created" → "returned"); Claude reads what the kid wrote and the
// sheet judges it against its own solutions (read, like in a practice). Checked, it counts like a practice session
// (recordCheck); a check that failed lets the kid give it back again. An item the photo left unsure counts once the
// kid tells Ibis what was written (clarify).
import type { Task } from '../content/types.ts';
import { Entity } from '../Entity.ts';
import { KidError } from '../KidError.ts';
import type { Session, SessionTask } from '../kids/types.ts';
import { checkNumber, checkWord, simplify } from '../practice/checkAnswer.ts';
import { starsFor } from '../practice/Practice.ts';
import type { WorksheetChecked, WorksheetCheckFailed, WorksheetMade } from './events.ts';
import type { WorksheetItemResult, WorksheetRecord } from './types.ts';

// How many tasks a sheet holds (shared/views/topics.ts MIN_SHEET_TASKS is the same minimum, a test keeps them equal).
export const SHEET_TASKS = { min: 4, max: 20 } as const;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1: they look alike in handwriting

// A code no other sheet of the kid has.
export function freeCode(used: ReadonlySet<string>, random: () => number = Math.random): string {
  for (let i = 0; i < 1000; i++) {
    const code = Array.from({ length: 3 }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join('');
    if (!used.has(code)) return code;
  }
  throw new Error('No free worksheet code');
}

const baseId = (t: Task) => t.id.replace(/~w\d+$/, ''); // a variant counts for the task it was made from

function judge(t: Task, read: string): { ok: boolean; tag?: string } {
  if (t.kind === 'choice') return { ok: simplify(read) === simplify(t.solutions[0]) };
  if (t.kind === 'number') return checkNumber(read, t.solutions[0]);
  return checkWord(read, t.solutions);
}

export type CheckCount = { right: number; total: number; unsure: number[] };

export class Worksheet extends Entity {
  #sheet: WorksheetRecord;

  private constructor(kidId: string, sheet: WorksheetRecord) {
    super(kidId);
    this.#sheet = sheet;
  }

  static restore(kidId: string, sheet: WorksheetRecord): Worksheet {
    return new Worksheet(kidId, sheet);
  }

  // A new sheet. The errors are for Ibis (only Ibis picks the tasks itself).
  static create(kidId: string, sheet: Omit<WorksheetRecord, 'status'>): Worksheet {
    const n = sheet.tasks.length;
    if (n < SHEET_TASKS.min || n > SHEET_TASKS.max)
      throw new Error(`A worksheet has ${SHEET_TASKS.min} to ${SHEET_TASKS.max} tasks (now ${n}).`);
    const made = new Worksheet(kidId, { ...sheet, status: 'created' });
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

  // The filled-in sheet comes back as a photo (saved as scan). Only once: a double click gives it back once.
  giveBack(scan: string): void {
    const s = this.#sheet;
    if (s.status !== 'created')
      throw new KidError(
        s.status === 'checked' ? 'Dieses Blatt ist schon geprüft.' : 'Ibis prüft dieses Blatt gerade.',
      );
    s.scan = scan;
    s.status = 'returned';
  }

  // Claude's answer (what the kid wrote per task number) → one result per task. Never trusts the answer blindly.
  // Where Claude was not sure what was written, the result is unsure (null) and Ibis asks the kid.
  read(answer: unknown): WorksheetItemResult[] {
    const sheet = this.#sheet;
    const a = (answer && typeof answer === 'object' ? answer : {}) as { code?: unknown; items?: unknown };
    if (a.code && String(a.code).trim().toUpperCase() !== sheet.code)
      throw new KidError(`Das Foto passt nicht zu Blatt ${sheet.code}.`);
    const out = new Map<number, WorksheetItemResult>();
    for (const raw of Array.isArray(a.items) ? a.items : []) {
      const n = Number((raw as { n?: unknown })?.n);
      if (!Number.isInteger(n) || n < 1 || n > sheet.tasks.length || out.has(n)) continue;
      const read = String((raw as { read?: unknown }).read ?? '')
        .trim()
        .slice(0, 120);
      const unsure = (raw as { unsure?: unknown }).unsure === true;
      if (unsure) {
        out.set(n, { n, read, correct: null });
        continue;
      }
      if (!read) {
        out.set(n, { n, read, correct: false, tag: 'leer' });
        continue;
      } // left empty = not right
      const r = judge(sheet.tasks[n - 1], read);
      out.set(n, { n, read, correct: r.ok, ...(r.ok || !r.tag ? {} : { tag: r.tag }) });
    }
    if (!out.size)
      throw new KidError(
        'Auf dem Foto konnte Ibis keine Antworten lesen. Mach bitte ein schärferes Foto vom ganzen Blatt.',
      );
    // A task number Claude did not report is unsure (not dropped): Ibis asks the kid about it.
    for (let n = 1; n <= sheet.tasks.length; n++) if (!out.has(n)) out.set(n, { n, read: '', correct: null });
    return [...out.values()].sort((x, y) => x.n - y.n);
  }

  // The check did not work (wrong sheet, unreadable photo, no Claude): the kid may give the sheet back again.
  checkFailed(error: string): void {
    const s = this.#sheet;
    if (s.status === 'checked') return;
    s.status = 'created';
    delete s.scan;
    const event: WorksheetCheckFailed = { type: 'WorksheetCheckFailed', sheetId: s.id, code: s.code, error };
    this.raise(event);
  }

  // A free sheet does the plan step the app found for it (stepForSheet); it belongs to that step's goal then.
  doesStep(step: { id: string; goalId?: string }): void {
    this.#sheet.stepId = step.id;
    this.#sheet.goalId ??= step.goalId;
  }

  // The checked sheet as a practice session: the unsure items do not count yet.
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
      stars: right * starsFor(1),
      tasks,
      worksheetId: s.id,
      ...(topicId ? { topicId } : {}),
      ...(s.goalId ? { goalId: s.goalId } : {}),
      ...(s.stepId ? { stepId: s.stepId } : {}),
    };
  }

  // Saves the result on the sheet. step: the plan step the app found for a free sheet (ticked off now).
  recordCheck(items: WorksheetItemResult[], sessionFile: string, step?: { id: string; title: string }): CheckCount {
    const s = this.#sheet;
    const counted = items.filter((i) => i.correct !== null);
    const right = counted.filter((i) => i.correct).length;
    const unsure = items.filter((i) => i.correct === null).map((i) => i.n);
    Object.assign(s, { status: 'checked', check: items, sessionFile });
    const event: WorksheetChecked = {
      type: 'WorksheetChecked',
      sheetId: s.id,
      code: s.code,
      right,
      total: counted.length,
      unsure,
      ...(step ? { step } : {}),
    };
    this.raise(event);
    return { right, total: counted.length, unsure };
  }

  // The kid told Ibis what was written where the photo was unclear: the item counts now. The errors are for Ibis.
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
      tag: correct ? undefined : tag || t.topic,
      taskId: baseId(t),
    };
  }

  toFile(): WorksheetRecord {
    return this.#sheet;
  }
}
