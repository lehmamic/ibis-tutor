import { SCHOOL_WAY_INTRO } from '../../../shared/views/workspace.ts';
import type { SheetAnswer, SheetItem, WorksheetPrintView } from '../../application/worksheets/worksheetView.ts';
import type { QuestionPart } from '../../domain/content/types.ts';
import { sceneSvg } from './sceneSvg.ts';

// Why: texts come from material and Claude, so they must never become HTML markup.
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const questionText = (question: QuestionPart[]) =>
  question.map((p) => (typeof p === 'string' ? esc(p) : `<b>${esc(p.big)}</b>`)).join('');

export const SHEET_CSS = `
@page { size: A4; margin: 14mm 15mm; }
* { box-sizing: border-box; }
body { font-family: "Avenir Next", "Helvetica Neue", Arial, sans-serif; color: #1b2747; font-size: 11.5pt; line-height: 1.4; margin: 0; }
.page { page-break-after: always; display: flex; flex-direction: column; gap: 8px; }
.page:last-child { page-break-after: auto; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border-bottom: 2px solid #b86d22; padding-bottom: 6px; margin-bottom: 4px; }
h1 { font-size: 20pt; margin: 0; font-weight: 800; }
.eyebrow { margin: 0; font-size: 8pt; letter-spacing: .1em; text-transform: uppercase; color: #b86d22; font-weight: 700; }
.meta { display: flex; flex-direction: column; gap: 5px; font-size: 9.5pt; text-align: right; white-space: nowrap; }
.task { break-inside: avoid; padding: 6px 0; border-bottom: 1px dashed #d8dce7; }
.task h2 { font-size: 11.5pt; margin: 0 0 6px; display: flex; align-items: center; gap: 8px; font-weight: 500; }
.task h2 > span:first-child { background: #1f4fd1; color: #fff; border-radius: 50%; width: 22px; height: 22px; display: inline-grid; place-items: center; font-size: 10pt; flex: none; font-weight: 700; }
.sure { margin-left: auto; font-size: 8pt; color: #5a647e; white-space: nowrap; }
.choices { display: flex; gap: 18px; padding-left: 30px; }
.choices span::before { content: "○ "; }
.line { margin-left: 30px; height: 26px; border-bottom: 1.3px dotted #1b2747; width: 60%; }
.graphic { margin-left: 30px; max-width: 80%; }
.figure { display: block; margin-left: 30px; max-width: calc(100% - 30px); height: auto; }
.box { border: 1.5px solid #c9d6f7; background: #e7eeff; border-radius: 8px; padding: 8px 12px; font-size: 10.5pt; margin-top: 10px; }
.box ol { margin: 4px 0 0; padding-left: 18px; }
.sol li { margin: 2px 0; }
.foot { margin-top: 14px; font-size: 8pt; color: #5a647e; }
.code { font: 800 14pt "Avenir Next", Arial, sans-serif; letter-spacing: .15em; border: 2px solid #1b2747; border-radius: 6px; padding: 1px 8px; align-self: flex-end; }
`;

const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

function originalImg(dataUrl: string | undefined): string {
  return dataUrl && PNG_DATA_URL.test(dataUrl)
    ? `<img class="graphic" alt="Abbildung aus dem Heft" src="${dataUrl}">`
    : '';
}

const answerHtml = (answer: SheetAnswer) =>
  answer.kind === 'choices'
    ? `<div class="choices">${answer.choices.map((c) => `<span>${esc(c)}</span>`).join('')}</div>`
    : answer.kind === 'line'
      ? '<div class="line"></div>'
      : '';

function figureHtml({ figure, taskId }: SheetItem, originals: ReadonlyMap<string, string>): string {
  switch (figure.kind) {
    case 'scene':
      return sceneSvg(figure.scene);
    case 'graphic':
      return `<img class="graphic" alt="${esc(figure.graphic.alt)}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(figure.graphic.svg)}">`;
    case 'original':
      return originalImg(originals.get(taskId));
    case 'none':
      return '';
  }
}

// Why a table: Chromium repeats thead and tfoot on every printed page, so the code shows on every page photo.
const WORKSHEET_CSS = `
@page { size: A4; margin: 12mm 15mm 10mm; }
body { font-size: 12pt; line-height: 1.45; }
.frame { width: 100%; border-collapse: collapse; }
.frame > thead td, .frame > tfoot td, .frame > tbody > tr > td { padding: 0; }
.strip { display: flex; justify-content: space-between; align-items: center; padding-bottom: 6px; font-size: 8.5pt; color: #5a647e; }
.codebox { display: inline-flex; flex-direction: column; align-items: center; border: 2.5px solid #1b2747; border-radius: 8px; padding: 2px 12px 4px; color: #1b2747; }
.codebox small { font: 700 6.5pt "Avenir Next", Arial, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #5a647e; }
.codebox b { font: 800 19pt "Avenir Next", Arial, sans-serif; letter-spacing: .22em; margin-right: -.22em; line-height: 1.05; }
.pagefoot { display: flex; justify-content: space-between; border-top: 1px solid #d8dce7; padding-top: 4px; margin-top: 10px; font-size: 8pt; color: #5a647e; }
header { align-items: flex-start; }
h1 { font-size: 21pt; line-height: 1.15; }
.fields { display: flex; gap: 22px; font-size: 10pt; margin: 4px 0 10px; }
.fields span { flex: 1; border-bottom: 1.3px solid #1b2747; padding-bottom: 2px; white-space: nowrap; }
.task { padding: 10px 0 12px; }
.task h2 { font-size: 12pt; margin-bottom: 8px; gap: 10px; align-items: flex-start; line-height: 1.4; }
.task h2 > span:first-child { width: 26px; height: 26px; font-size: 11pt; margin-top: -2px; }
.choices { padding-left: 36px; gap: 26px; font-size: 12pt; }
.choices span::before { content: ""; display: inline-block; width: 13px; height: 13px; border: 1.5px solid #1b2747; border-radius: 50%; margin-right: 7px; vertical-align: -1px; }
.line { margin-left: 36px; height: 36px; width: 70%; border-bottom: 1.5px solid #1b2747; }
.graphic, .figure { margin-left: 36px; }
.box { break-inside: avoid; margin-top: 14px; }
.solutions { columns: 2; column-gap: 28px; list-style: none; padding: 0; margin: 8px 0 0; }
.solutions li { break-inside: avoid; padding: 5px 0; border-bottom: 1px dashed #d8dce7; }
.solutions li b:first-child { display: inline-block; min-width: 26px; color: #1f4fd1; }
`;

const CODE = /^[A-Z0-9]{1,8}$/;

function framed(title: string, code: string, label: string, body: string): string {
  const shown = CODE.test(code) ? code : esc(code);
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SHEET_CSS}${WORKSHEET_CSS}</style></head><body>
<table class="frame">
<thead><tr><td><div class="strip"><span>${esc(label)}</span><span class="codebox"><small>Code</small><b>${shown}</b></span></div></td></tr></thead>
<tfoot><tr><td><div class="pagefoot"><span>${esc(title)}</span><span>Blatt ${shown} · Ibis Tutor</span></div></td></tr></tfoot>
<tbody><tr><td>${body}</td></tr></tbody>
</table></body></html>`;
}

const eyebrowOf = ({ test, subject }: Pick<WorksheetPrintView, 'test' | 'subject'>) =>
  (test ? 'Probeprüfung' : 'Arbeitsblatt') + ' · ' + subject;

export function sheetHtml(
  { title, subject, code, test, askSure, minutes, tips, items }: WorksheetPrintView,
  originals: ReadonlyMap<string, string> = new Map(),
): string {
  const sure = askSure ? '<span class="sure">Wie sicher? ○○○</span>' : '';
  const tasks = items
    .map(
      (item, i) =>
        `<div class="task"><h2><span>${i + 1}</span> <span>${questionText(item.question)}</span> ${sure}</h2>${figureHtml(item, originals)}${answerHtml(item.answer)}</div>`,
    )
    .join('');
  const time = minutes ? `Zeit: ___ Min. (Ziel: ${minutes} Min.)` : 'Zeit: ___ Min.';
  const tipList = tips.map((tip) => `<li>${esc(tip)}</li>`).join('\n    ');
  return framed(
    title,
    code,
    eyebrowOf({ test, subject }),
    `<header><h1>${esc(title)}</h1></header>
  <div class="fields"><span>Name:</span><span>Datum:</span><span>${time}</span></div>
  ${tasks}
  <div class="box"><b>Fertig? So lernst du am meisten:</b><ol>
    ${tipList}</ol></div>`,
  );
}

const schoolWayHtml = ({ schoolWay }: SheetItem) =>
  schoolWay ? `<br><b class="way">${SCHOOL_WAY_INTRO}</b> ${esc(schoolWay)}` : '';

export function solutionsHtml({ title, subject, code, test, items }: WorksheetPrintView): string {
  const solutions = items
    .map(
      (t, i) =>
        `<li><b>${i + 1}.</b> ${esc(t.solution)}${t.explain ? ' – ' + esc(t.explain) : ''}${schoolWayHtml(t)}</li>`,
    )
    .join('');
  return framed(
    title,
    code,
    'Lösungsblatt · ' + eyebrowOf({ test, subject }),
    `<header><div><p class="eyebrow">Lösungsblatt · erst nach dem Lösen anschauen</p><h1>${esc(title)}</h1></div></header>
  <ol class="solutions">${solutions}</ol>
  <p class="foot">Erstellt am ${new Date().toLocaleDateString('de-CH')} mit Ibis Tutor</p>`,
  );
}
