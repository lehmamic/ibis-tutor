// pdfPages.ts – How many pages Claude reads of a material (a PDF can have many): its time and how many words and
// tasks it may bring.
import fs from 'node:fs/promises';
import path from 'node:path';

import { TIME_LIMIT_MS } from '../claude/claude.ts';
import { kidFolder } from '../persistence/storage.ts';

// Claude reads every page and writes the words and exercises of all of them: each more page gets more time.
export const PAGE_TIME_MS = 90_000;
export const MAX_PAGES = 40; // counted at most (time and limits): more is no school material any more
export const materialTime = (pages: number): number =>
  TIME_LIMIT_MS + (Math.min(MAX_PAGES, Math.max(1, pages)) - 1) * PAGE_TIME_MS;

// How many pages the files of a material have: a photo is one page, a PDF as many as it has.
export async function materialPages(kidId: string, files: string[]): Promise<number> {
  let pages = 0;
  for (const f of files)
    pages += /\.pdf$/i.test(f)
      ? pdfPages(await fs.readFile(path.join(kidFolder(kidId), 'material', f)).catch(() => Buffer.alloc(0)))
      : 1;
  return Math.min(MAX_PAGES, Math.max(1, pages));
}

// The pages of a PDF, to give Claude enough time and room:
//  1. the page tree says it ("/Type /Pages … /Count 12"; the biggest count is the root): sure, also in a
//     linearized or changed PDF, as long as the tree is readable text;
//  2. a plain PDF (no object streams "/ObjStm", no later update "/Prev"): its page objects ("/Type /Page");
//  3. else a guess (GUESSED_PAGES): enough for a chapter, without keeping a stuck job running for an hour.
export const GUESSED_PAGES = 10;
export function pdfPages(pdf: Buffer): number {
  const text = pdf.toString('latin1');
  const trees = [...text.matchAll(/<<(?:(?!>>)[\s\S])*?\/Type\s*\/Pages\b(?:(?!>>)[\s\S])*?>>/g)].map((m) =>
    Number(/\/Count\s+(\d+)/.exec(m[0])?.[1] ?? 0),
  );
  const tree = Math.max(0, ...trees);
  const plain = /\/ObjStm\b|\/Prev\s+\d/.test(text) ? 0 : (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  return Math.min(MAX_PAGES, Math.max(1, tree || plain || GUESSED_PAGES));
}
