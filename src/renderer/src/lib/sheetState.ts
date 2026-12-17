import type { WorksheetListItem } from '../../../shared/views/worksheets.ts';

export type SheetState = 'created' | 'printed' | 'returned' | 'reading' | 'checked';

export const SHEET_STEPS: readonly { state: SheetState; label: string }[] = [
  { state: 'created', label: 'erstellt' },
  { state: 'printed', label: 'gedruckt' },
  { state: 'returned', label: 'zurückgegeben' },
  { state: 'reading', label: 'wird gelesen' },
  { state: 'checked', label: 'geprüft' },
];

type Sheet = Pick<WorksheetListItem, 'status' | 'printedAt' | 'reading'>;

export function sheetState(sheet: Sheet): SheetState {
  if (sheet.reading) return 'reading';
  if (sheet.status === 'checked') return 'checked';
  if (sheet.status === 'returned') return 'returned';
  return sheet.printedAt ? 'printed' : 'created';
}

export const stepIndex = (state: SheetState): number => SHEET_STEPS.findIndex((s) => s.state === state);

export const stateLabel = (state: SheetState): string => SHEET_STEPS[stepIndex(state)].label;

export function numberRanges(numbers: readonly number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(start === sorted[i] ? String(start) : `${start}–${sorted[i]}`);
  }
  return ranges.join(', ');
}

export const missingText = (missing: readonly number[]): string =>
  missing.length === 1
    ? `Aufgabe ${missing[0]} fehlt auf den Fotos.`
    : `Aufgaben ${numberRanges(missing)} fehlen auf den Fotos.`;

export function sheetLine(sheet: WorksheetListItem): string {
  const state = sheetState(sheet);
  if (state === 'reading') return 'Ibis liest dein Blatt …';
  if (!sheet.score) return stateLabel(state);
  const { right, total, unsure } = sheet.score;
  return `${right} von ${total} richtig${unsure ? `, ${unsure} offen` : ''}`;
}

export type SheetGroup = { key: string; title?: string; sheets: WorksheetListItem[] };

const MIXED = 'Gemischt';

// Why topics in their order first: the folder reads like the subject page, mixed sheets come last.
export function subjectFolder(
  sheets: readonly WorksheetListItem[],
  topics: readonly { id: string; name: string }[],
): SheetGroup[] {
  const byTopic = topics.map((t) => ({
    key: t.id,
    title: t.name,
    sheets: sheets.filter((s) => s.currentTopicId === t.id),
  }));
  const known = new Set(topics.map((t) => t.id));
  const mixed = sheets.filter((s) => !s.currentTopicId || !known.has(s.currentTopicId));
  return [...byTopic, { key: 'mixed', title: MIXED, sheets: mixed }].filter((g) => g.sheets.length);
}
