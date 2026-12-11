import { MAX_MATERIAL_PAGES } from '../../domain/material/cleanResult.ts';
import { TIME_LIMIT_MS } from '../claude/claude.ts';

export const PAGE_TIME_MS = 90_000;
// Why a cap: more pages is no school material any more.
const MAX_PAGES = MAX_MATERIAL_PAGES;
export const materialTime = (pages: number): number =>
  TIME_LIMIT_MS + (Math.min(MAX_PAGES, Math.max(1, pages)) - 1) * PAGE_TIME_MS;

// Why 10 as the guess: enough for a chapter, without keeping a stuck job running for an hour.
export const GUESSED_PAGES = 10;
// Why the page tree first: page objects ("/Type /Page") can only be counted in a plain PDF (no "/ObjStm", no "/Prev").
export function pdfPages(pdf: Buffer): number {
  const text = pdf.toString('latin1');
  const trees = [...text.matchAll(/<<(?:(?!>>)[\s\S])*?\/Type\s*\/Pages\b(?:(?!>>)[\s\S])*?>>/g)].map((m) =>
    Number(/\/Count\s+(\d+)/.exec(m[0])?.[1] ?? 0),
  );
  const tree = Math.max(0, ...trees);
  const plain = /\/ObjStm\b|\/Prev\s+\d/.test(text) ? 0 : (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  return Math.min(MAX_PAGES, Math.max(1, tree || plain || GUESSED_PAGES));
}
