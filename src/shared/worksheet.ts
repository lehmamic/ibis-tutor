// worksheet.ts – Builds a printable worksheet (A4) from exercises, in the design of the Lernstation sheets:
// ink-blue text, copper lines, round blue task numbers, "Wie sicher? ○○○", and a separate solution page.
// The engine room prints this HTML to a PDF (see src/main/worksheets.ts).
// The sheet has a short code (e.g. "A7K"). When the kid sends a photo of the filled-in sheet, Ibis
// knows which tasks it was. There is no name on the sheet, only an empty line to write it.
import type { Task } from "./types.ts";

// Texts go into HTML, so we must escape < > & " ' (otherwise a word like "<b>" would become bold).
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const questionText = (t: Task) => t.question.map((p) => (typeof p === "string" ? esc(p) : `<b>${esc(p.big)}</b>`)).join("");

const CSS = `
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
.box { border: 1.5px solid #c9d6f7; background: #e7eeff; border-radius: 8px; padding: 8px 12px; font-size: 10.5pt; margin-top: 10px; }
.box ol { margin: 4px 0 0; padding-left: 18px; }
.sol li { margin: 2px 0; }
.foot { margin-top: 14px; font-size: 8pt; color: #5a647e; }
.code { font: 800 14pt "Avenir Next", Arial, sans-serif; letter-spacing: .15em; border: 2px solid #1b2747; border-radius: 6px; padding: 1px 8px; align-self: flex-end; }
`;

// A worksheet has this many tasks at least (worksheets.ts checks it; the step card says when a scope has fewer).
export const MIN_SHEET_TASKS = 4;

export function worksheetHtml({ title, subject, code, tasks, test = false, minutes }: { title: string; subject: string; code: string; tasks: Task[]; test?: boolean; minutes?: number }): string {
  const sure = test ? "" : '<span class="sure">Wie sicher? ○○○</span>';
  const items = tasks.map((t, i) => {
    const answer = t.kind === "choice" ? `<div class="choices">${(t.choices || []).map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : '<div class="line"></div>';
    const graphic = t.graphic ? `<img class="graphic" alt="${esc(t.graphic.alt)}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(t.graphic.svg)}">` : "";
    return `<div class="task"><h2><span>${i + 1}</span> ${questionText(t)} ${sure}</h2>${graphic}${answer}</div>`;
  }).join("");
  const solutions = tasks.map((t, i) => `<li><b>${i + 1}.</b> ${esc(t.solutions[0])}${t.explain ? " – " + esc(t.explain) : ""}</li>`).join("");
  const eyebrow = (test ? "Probeprüfung" : "Arbeitsblatt") + " · " + esc(subject) + " · Blatt " + esc(code);
  const time = test ? `Zeit ____ Min. (Ziel: ${Number(minutes) || 20} Min.)` : "Zeit ____ Min.";
  const tips = test
    ? `<li>Löse alles ohne Hilfe, wie in einer echten Prüfung. Schau erst am Schluss aufs Lösungsblatt.</li>
    <li>Fotografiere das Blatt und gib es in Ibis Tutor zurück («Blatt zurückgeben», Blatt ${esc(code)}).</li>`
    : `<li>Kontrolliere erst jetzt mit dem Lösungsblatt. Korrigiere Fehler mit Farbe.</li>
    <li>Schau dir bei jedem Fehler an: Was habe ich falsch gedacht?</li>
    <li>Fotografiere das Blatt und gib es in Ibis Tutor zurück («Blatt zurückgeben», Blatt ${esc(code)}). Dann weiss Ibis, was du noch üben musst.</li>`;
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<section class="page">
  <header><div><p class="eyebrow">${eyebrow}</p><h1>${esc(title)}</h1></div>
  <div class="meta"><span>Name ____________</span><span>Datum ________</span><span>${time}</span><span class="code">${esc(code)}</span></div></header>
  ${items}
  <div class="box"><b>Fertig? So lernst du am meisten:</b><ol>
    ${tips}</ol></div>
</section>
<section class="page sol">
  <header><div><p class="eyebrow">Lösungsblatt · erst nach dem Lösen anschauen</p><h1>Lösungen</h1></div></header>
  <ol style="list-style:none;padding:0">${solutions}</ol>
  <p class="foot">${esc(title)} · Blatt ${esc(code)} · erstellt am ${new Date().toLocaleDateString("de-CH")} mit Ibis Tutor</p>
</section></body></html>`;
}
