import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

const OSASCRIPT = '/usr/bin/osascript';
const SIPS = '/usr/bin/sips';
const LONGEST_SIDE = 1600;
const CONVERT_TIMEOUT_MS = 30_000;

const PDF_SCRIPT = `
ObjC.import('PDFKit');
ObjC.import('AppKit');
function run([file, folder, side, ...wanted]) {
  const pdf = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(file));
  if (pdf.isNil()) throw new Error('no pdf');
  const total = Number(pdf.pageCount);
  const pages = wanted.map(Number).filter((n) => n <= total);
  for (const n of pages) {
    const page = pdf.pageAtIndex(n - 1);
    const { width, height } = page.boundsForBox($.kPDFDisplayBoxCropBox).size;
    const scale = Number(side) / Math.max(width, height);
    const turned = Number(page.rotation) % 180 !== 0;
    const [w, h] = (turned ? [height, width] : [width, height]).map((length) => Math.round(length * scale));
    const picture = page.thumbnailOfSizeForBox($.NSMakeSize(w, h), $.kPDFDisplayBoxCropBox);
    const bitmap = $.NSBitmapImageRep.imageRepWithData(picture.TIFFRepresentation);
    const png = bitmap.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));
    if (!png.writeToFileAtomically(folder + '/' + n + '.png', true)) throw new Error('not written');
  }
  return JSON.stringify({ total, pages });
}`;

export type PdfPictures = { total: number; pages: number[]; pictures: Buffer[] };

async function inScratch<T>(scratch: string, work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await fs.mkdtemp(path.join(scratch, 'pictures-'));
  try {
    return await work(folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

export const pdfPictures = (file: string, wanted: number[], scratch: string): Promise<PdfPictures> =>
  inScratch(scratch, async (folder) => {
    const args = ['-l', 'JavaScript', '-e', PDF_SCRIPT, file, folder, String(LONGEST_SIDE), ...wanted.map(String)];
    const { stdout } = await run(OSASCRIPT, args, { timeout: CONVERT_TIMEOUT_MS });
    const { total, pages } = JSON.parse(stdout) as Omit<PdfPictures, 'pictures'>;
    const pictures = await Promise.all(pages.map((n) => fs.readFile(path.join(folder, `${n}.png`))));
    return { total, pages, pictures };
  });

export const smallerJpg = (file: string, scratch: string): Promise<Buffer> =>
  inScratch(scratch, async (folder) => {
    const out = path.join(folder, 'picture.jpg');
    const args = ['-s', 'format', 'jpeg', '-Z', String(LONGEST_SIDE), file, '--out', out];
    await run(SIPS, args, { timeout: CONVERT_TIMEOUT_MS });
    return fs.readFile(out);
  });
