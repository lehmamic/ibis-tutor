import katex from 'katex';

import type { Color, KidScene, Primitive, PrimStyle, XY } from '../../domain/representations/types.ts';

const PRINT: Record<Color, string> = {
  ink: '#1b2747',
  muted: '#8a93a8',
  accent: '#b86d22',
  mark: '#1f4fd1',
  paper: '#ffffff',
  soft: '#e7eeff',
  none: 'none',
};
const INPUT_HEIGHT = 7;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pts = (ps: readonly XY[]) => ps.map((p) => `${p[0]},${p[1]}`).join(' ');
const stroke = (s: PrimStyle) =>
  `stroke="${PRINT[s.stroke]}" fill="${PRINT[s.fill]}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"` +
  (s.dash ? ` stroke-dasharray="${s.width * 4} ${s.width * 3}"` : '');

function primitive(p: Primitive): string {
  switch (p.kind) {
    case 'line':
      return `<line x1="${p.from[0]}" y1="${p.from[1]}" x2="${p.to[0]}" y2="${p.to[1]}" ${stroke(p.style)}/>`;
    case 'poly':
      return `<${p.closed ? 'polygon' : 'polyline'} points="${pts(p.points)}" ${stroke(p.style)}/>`;
    case 'circle':
      return `<circle cx="${p.center[0]}" cy="${p.center[1]}" r="${p.r}" ${stroke(p.style)}/>`;
    case 'text':
      return `<text x="${p.at[0]}" y="${p.at[1]}" font-size="${p.size}" text-anchor="${p.anchor}" font-weight="${p.bold ? 700 : 400}" fill="${PRINT[p.color]}">${esc(p.text)}</text>`;
    case 'formula': {
      const math = katex.renderToString(p.tex, {
        output: 'mathml',
        throwOnError: false,
        trust: false,
        maxSize: 10,
        maxExpand: 200,
      });
      return `<foreignObject x="${p.at[0] - 40}" y="${p.at[1] - p.size * 1.4}" width="80" height="${p.size * 2.8}"><div xmlns="http://www.w3.org/1999/xhtml" style="font-size:${p.size}px;text-align:center;line-height:${p.size * 2.8}px">${math}</div></foreignObject>`;
    }
  }
}

function paperFields(scene: KidScene): string {
  return scene.fields
    .map((f) => {
      const s = f.shape;
      if (s.kind === 'input')
        return `<rect x="${s.at[0] - s.width / 2}" y="${s.at[1] - INPUT_HEIGHT / 2}" width="${s.width}" height="${INPUT_HEIGHT}" rx="1" fill="#ffffff" stroke="${PRINT.ink}" stroke-width="0.3"/>`;
      if (s.kind === 'regions')
        return s.shapes
          .map((shape) => `<polygon points="${pts(shape)}" fill="#ffffff" stroke="${PRINT.ink}" stroke-width="0.35"/>`)
          .join('');
      if (s.kind === 'point-grid' || s.kind === 'segment') {
        const g = s.grid;
        const dots: string[] = [];
        for (let x = 0; x <= g.cols; x++)
          for (let y = 0; y <= g.rows; y++)
            dots.push(
              `<circle cx="${g.at[0] + x * g.cell}" cy="${g.at[1] + y * g.cell}" r="0.45" fill="${PRINT.muted}"/>`,
            );
        return dots.join('');
      }
      return '';
    })
    .join('');
}

export function sceneSvg(scene: KidScene): string {
  const [w, h] = scene.size;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="figure" role="img" aria-label="${esc(scene.alt)}" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">` +
    `<title>${esc(scene.alt)}</title>` +
    scene.items.map(primitive).join('') +
    paperFields(scene) +
    '</svg>'
  );
}
