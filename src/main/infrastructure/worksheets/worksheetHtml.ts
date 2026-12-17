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

export function worksheetHtml(
  { title, subject, code, test, askSure, minutes, tips, items }: WorksheetPrintView,
  originals: ReadonlyMap<string, string> = new Map(),
): string {
  const sure = askSure ? '<span class="sure">Wie sicher? ○○○</span>' : '';
  const tasks = items
    .map(
      (item, i) =>
        `<div class="task"><h2><span>${i + 1}</span> ${questionText(item.question)} ${sure}</h2>${figureHtml(item, originals)}${answerHtml(item.answer)}</div>`,
    )
    .join('');
  const solutions = items
    .map((t, i) => `<li><b>${i + 1}.</b> ${esc(t.solution)}${t.explain ? ' – ' + esc(t.explain) : ''}</li>`)
    .join('');
  const eyebrow = (test ? 'Probeprüfung' : 'Arbeitsblatt') + ' · ' + esc(subject) + ' · Blatt ' + esc(code);
  const time = minutes ? `Zeit ____ Min. (Ziel: ${minutes} Min.)` : 'Zeit ____ Min.';
  const tipList = tips.map((tip) => `<li>${esc(tip)}</li>`).join('\n    ');
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SHEET_CSS}</style></head><body>
<section class="page">
  <header><div><p class="eyebrow">${eyebrow}</p><h1>${esc(title)}</h1></div>
  <div class="meta"><span>Name ____________</span><span>Datum ________</span><span>${time}</span><span class="code">${esc(code)}</span></div></header>
  ${tasks}
  <div class="box"><b>Fertig? So lernst du am meisten:</b><ol>
    ${tipList}</ol></div>
</section>
<section class="page sol">
  <header><div><p class="eyebrow">Lösungsblatt · erst nach dem Lösen anschauen</p><h1>Lösungen</h1></div></header>
  <ol style="list-style:none;padding:0">${solutions}</ol>
  <p class="foot">${esc(title)} · Blatt ${esc(code)} · erstellt am ${new Date().toLocaleDateString('de-CH')} mit Ibis Tutor</p>
</section></body></html>`;
}
