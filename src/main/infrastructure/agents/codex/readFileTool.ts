import fs from 'node:fs/promises';
import path from 'node:path';

import { type Fields, textOf } from '../shared/jsonFields.ts';
import { READ_FILE } from './codexProtocol.ts';
import { pdfPictures, smallerJpg } from './pdfPictures.ts';

type Content = { type: 'inputText'; text: string } | { type: 'inputImage'; imageUrl: string };
export type ReadFileAnswer = { contentItems: Content[]; success: boolean };
export type ReadableFolders = { kid?: string; store?: string; scratch: string };

export const NOT_READABLE = 'This file cannot be read.';
const FIRST_PAGES = 10;
const MAX_FILE_BYTES = 30_000_000;
const LARGE_PICTURE_BYTES = 1_000_000;
const MAX_TEXT_CHARS = 400_000;
const PAGES = /^(\d{1,4})(?:-(\d{1,4}))?$/;
const PICTURES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
const HEIC = ['.heic', '.heif'];

// Why: the models of Codex call tools from a script; there the answer is one string, and a picture the script does not
// hand on is never seen. Without the first line Codex cuts a long text.
const IN_A_SCRIPT = `In an exec script the answer is one string, with each picture as a line "data:image/…". Always hand all of it on, like this:
// @exec: {"max_output_tokens": 100000}
const answer = await tools.${READ_FILE}({ path: "…" });
const isPicture = (line) => line.startsWith("data:image/");
const lines = answer.split("\\n");
text(lines.filter((line) => !isPicture(line)).join("\\n"));
lines.filter(isPicture).forEach((line) => image(line));`;

export const readFileSpec = {
  type: 'function',
  name: READ_FILE,
  description: `Reads one file of the current folder or of a skill. Text comes back as text; a photo, a scan or the pages of a PDF come back as pictures. ${IN_A_SCRIPT}`,
  inputSchema: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'The path, absolute or relative to the current folder.' },
      pages: {
        type: 'string',
        description: `Only for a PDF: a page ("3") or a range ("11-20"), at most ${FIRST_PAGES} pages. Without it the first ${FIRST_PAGES}.`,
      },
    },
    required: ['path'],
    additionalProperties: false,
  },
} as const;

const text = (value: string): Content => ({ type: 'inputText', text: value });
const picture = (data: Buffer, mime: string): Content => ({
  type: 'inputImage',
  imageUrl: `data:${mime};base64,${data.toString('base64')}`,
});

const inside = (folder: string, file: string): boolean => {
  const relative = path.relative(folder, file);
  return !!relative && relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
};

// Why real paths: a link or another spelling of the path must not lead out of the released folders.
async function released(requested: string, { kid, store }: ReadableFolders): Promise<string> {
  const base = kid ?? store;
  if (!base || !requested) throw new Error(NOT_READABLE);
  const file = await fs.realpath(path.resolve(base, requested));
  const folders = await Promise.all([kid, store].flatMap((folder) => (folder ? [fs.realpath(folder)] : [])));
  if (!folders.some((folder) => inside(folder, file))) throw new Error(NOT_READABLE);
  const { size } = await fs.stat(file);
  if (size > MAX_FILE_BYTES) throw new Error(NOT_READABLE);
  return file;
}

function wantedPages(pages: string): number[] {
  const range = PAGES.exec(pages.trim());
  const first = Math.max(1, Number(range?.[1] ?? 1));
  const last = range ? Number(range[2] ?? first) : FIRST_PAGES;
  const count = Math.min(FIRST_PAGES, Math.max(1, last - first + 1));
  return Array.from({ length: count }, (_, i) => first + i);
}

async function pdf(file: string, pages: string, scratch: string): Promise<Content[]> {
  const { total, pages: shown, pictures } = await pdfPictures(file, wantedPages(pages), scratch);
  const which = shown.length ? `These are the pages ${shown.join(', ')}.` : 'It does not have these pages.';
  return [text(`The PDF has ${total} pages. ${which}`), ...pictures.map((data) => picture(data, 'image/png'))];
}

async function plainText(file: string): Promise<Content[]> {
  const content = await fs.readFile(file, 'utf8');
  if (content.includes('\0')) throw new Error(NOT_READABLE);
  if (content.length <= MAX_TEXT_CHARS) return [text(content)];
  return [text(content.slice(0, MAX_TEXT_CHARS)), text(`The file is longer; this is its start.`)];
}

async function photo(file: string, mime: string | undefined, scratch: string): Promise<Content> {
  const { size } = await fs.stat(file);
  if (mime && size <= LARGE_PICTURE_BYTES) return picture(await fs.readFile(file), mime);
  return picture(await smallerJpg(file, scratch), 'image/jpeg');
}

async function contentOf(file: string, pages: string, scratch: string): Promise<Content[]> {
  const ending = path.extname(file).toLowerCase();
  if (ending === '.pdf') return pdf(file, pages, scratch);
  if (HEIC.includes(ending) || PICTURES[ending]) return [await photo(file, PICTURES[ending], scratch)];
  return plainText(file);
}

export async function readReleasedFile(args: Fields, folders: ReadableFolders): Promise<ReadFileAnswer> {
  try {
    const file = await released(textOf(args.path), folders);
    return { contentItems: await contentOf(file, textOf(args.pages), folders.scratch), success: true };
  } catch {
    // Why silent and always the same words: the answer must not tell Codex which files exist outside its folders.
    return { contentItems: [text(NOT_READABLE)], success: false };
  }
}
