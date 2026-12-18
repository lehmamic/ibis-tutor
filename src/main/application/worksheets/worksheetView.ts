import type { Graphic, QuestionPart, Task } from '../../domain/content/types.ts';
import { kidScene } from '../../domain/representations/kidScene.ts';
import { sceneOf } from '../../domain/representations/resolve.ts';
import type { KidScene } from '../../domain/representations/types.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { NO_SCHOOL_WAY, type SchoolWayOf } from '../../domain/workspace/schoolWays.ts';

export type SheetFigure =
  | { kind: 'scene'; scene: KidScene }
  | { kind: 'graphic'; graphic: Graphic }
  | { kind: 'original'; file: string }
  | { kind: 'none' };

export type SheetAnswer = { kind: 'choices'; choices: string[] } | { kind: 'line' } | { kind: 'none' };

export type SheetItem = {
  taskId: string;
  question: QuestionPart[];
  figure: SheetFigure;
  answer: SheetAnswer;
  solution: string;
  explain?: string;
  schoolWay?: string;
};

export type WorksheetPrintView = {
  title: string;
  subject: string;
  code: string;
  test: boolean;
  askSure: boolean;
  minutes?: number;
  tips: string[];
  items: SheetItem[];
};

// Why this order: a figure the app draws beats a picture from Claude, and both beat the crop from the photo.
export function figureOf(task: Task): SheetFigure {
  const scene = task.representation ? sceneOf(task.representation) : null;
  if (scene) return { kind: 'scene', scene: kidScene(scene, false) };
  if (task.graphic) return { kind: 'graphic', graphic: task.graphic };
  if (task.original && !task.representation) return { kind: 'original', file: task.original };
  return { kind: 'none' };
}

const answerOf = (task: Task): SheetAnswer =>
  task.kind === 'choice'
    ? { kind: 'choices', choices: task.choices ?? [] }
    : task.kind === 'representation'
      ? { kind: 'none' }
      : { kind: 'line' };

const RETURN_TIP = (code: string) =>
  `Fotografiere jede Seite und gib alle Fotos zusammen in Ibis Tutor zurück («Blatt zurückgeben», Blatt ${code}).`;

// Why other tips in a test: a practice test is solved like a real exam, the check comes only at the end.
const tipsFor = (test: boolean, code: string): string[] =>
  test
    ? ['Löse alles ohne Hilfe, wie in einer echten Prüfung. Schau erst am Schluss aufs Lösungsblatt.', RETURN_TIP(code)]
    : [
        'Kontrolliere erst jetzt mit dem Lösungsblatt. Korrigiere Fehler mit Farbe.',
        'Schau dir bei jedem Fehler an: Was habe ich falsch gedacht?',
        `${RETURN_TIP(code)} Dann weiss Ibis, was du noch üben musst.`,
      ];

export function worksheetView(
  sheet: Pick<WorksheetRecord, 'title' | 'code' | 'tasks' | 'test'>,
  print: { subjectName: string; minutes?: number; schoolWay?: SchoolWayOf },
): WorksheetPrintView {
  const test = !!sheet.test;
  const schoolWay = print.schoolWay ?? NO_SCHOOL_WAY;
  return {
    title: sheet.title,
    subject: print.subjectName,
    code: sheet.code,
    test,
    askSure: !test,
    ...(test && print.minutes ? { minutes: print.minutes } : {}),
    tips: tipsFor(test, sheet.code),
    items: sheet.tasks.map((t) => {
      const way = schoolWay(t.wordId ?? t.id);
      return {
        taskId: t.id,
        question: t.question,
        figure: figureOf(t),
        answer: answerOf(t),
        solution: t.solutions[0],
        ...(t.explain ? { explain: t.explain } : {}),
        ...(way ? { schoolWay: way } : {}),
      };
    }),
  };
}
