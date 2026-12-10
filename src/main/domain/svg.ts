// Why: SVG from Claude is untrusted; it is used only when plain (no scripts, no links out, no embedded pages, not
// too big).
export function safeSvg(text: string | undefined): string | null {
  const match = /<svg[\s\S]*<\/svg>/i.exec(text || '');
  if (!match) return null;
  const svg = match[0];
  const forbidden =
    /<script|<foreignObject|<iframe|<image|\son\w+\s*=|javascript:|(?:href|src)\s*=\s*["'](?!#)|url\(\s*["']?(?!#)|@import/i;
  if (forbidden.test(svg) || svg.length > 60_000) return null;
  return svg;
}
