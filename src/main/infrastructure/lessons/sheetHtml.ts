import type { GlossaryPageView, ReferenceBlockView, ReferenceView } from '../../../shared/views/lessons.ts';
import { sceneSvg } from '../worksheets/sceneSvg.ts';
import { esc, SHEET_CSS } from '../worksheets/worksheetHtml.ts';

// Why no fixed height: the printer scales a long sheet onto one page (fitToOnePage) instead of cutting it off.
const REFERENCE_CSS = `
.sheet { display: flex; flex-direction: column; gap: 6px; font-size: 10.5pt; }
.block { break-inside: avoid; margin: 0; }
.rule { border: 1.5px solid #c9d6f7; background: #e7eeff; border-radius: 8px; padding: 6px 10px; font-weight: 600; }
.example { border-left: 3px solid #b86d22; padding: 2px 10px; }
.example ol { margin: 2px 0; padding-left: 18px; }
.src { display: block; font-size: 7.5pt; color: #5a647e; font-weight: 400; }
.figure { max-height: 45mm; width: auto; margin-left: 0; }
.terms { display: grid; grid-template-columns: max-content 1fr; gap: 4px 14px; margin: 0; }
.terms dt { font-weight: 700; break-inside: avoid; }
.terms dd { margin: 0; break-inside: avoid; }
`;

const source = (text: string) => `<span class="src">Quelle: ${esc(text)}</span>`;

function blockHtml(block: ReferenceBlockView): string {
  switch (block.type) {
    case 'rule':
      return `<p class="block rule">${esc(block.text)}${source(block.source)}</p>`;
    case 'text':
      return `<p class="block">${esc(block.text)}${source(block.source)}</p>`;
    case 'example':
      return `<div class="block example"><b>Beispiel: ${esc(block.problem)}</b><ol>${block.steps
        .map((s) => `<li>${esc(s)}</li>`)
        .join('')}</ol>Ergebnis: <b>${esc(block.result)}</b>${source(block.source)}</div>`;
    case 'picture':
      return `<div class="block">${sceneSvg(block.scene)}<p>${esc(block.caption)}${source(block.source)}</p></div>`;
    case 'glossary':
      return `<p class="block"><b>${esc(block.term)}:</b> ${esc(block.definition)}${block.text ? ' – ' + esc(block.text) : ''}</p>`;
    case 'lesson':
      return `<p class="block">${esc(block.text)} (Lektion «${esc(block.title)}»)</p>`;
  }
}

const page = (title: string, eyebrow: string, body: string, foot: string, onePage: boolean) =>
  `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${SHEET_CSS}${REFERENCE_CSS}</style></head><body>
<section class="page"><div${onePage ? ' class="sheet"' : ''}>
  <header><div><p class="eyebrow">${eyebrow}</p><h1>${esc(title)}</h1></div></header>
  ${body}
  <p class="foot">${foot}</p>
</div></section></body></html>`;

export function referenceHtml(sheet: ReferenceView): string {
  return page(
    sheet.title,
    `Spickzettel · ${esc(sheet.subject)} · ${esc(sheet.topic)}`,
    sheet.blocks.map(blockHtml).join(''),
    `Selber nachschauen: ${esc(sheet.mainSource)} · Fassung ${sheet.version} · gedruckt am ${new Date().toLocaleDateString('de-CH')} mit Ibis Tutor`,
    true,
  );
}

export function glossaryHtml(glossary: GlossaryPageView): string {
  const terms = glossary.terms.map((t) => `<dt>${esc(t.term)}</dt><dd>${esc(t.definition)}</dd>`).join('');
  return page(
    'Glossar',
    `Glossar · ${esc(glossary.subject)}`,
    `<dl class="terms">${terms}</dl>`,
    `${glossary.terms.length} Begriffe · gedruckt am ${new Date().toLocaleDateString('de-CH')} mit Ibis Tutor`,
    false,
  );
}
