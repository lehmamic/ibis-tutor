export const FIT_SCALES = [1, 0.9, 0.8, 0.7, 0.6] as const;

const PAGE_OBJECT = /\/Type\s*\/Page(?![A-Za-z])/g;

export const pdfPageCount = (pdf: Buffer): number => pdf.toString('latin1').match(PAGE_OBJECT)?.length ?? 0;

type PrintAt = (scale: number, onlyFirstPage?: boolean) => Promise<Buffer>;

// Why smaller steps and the first page last: the print window runs no script to measure the content, so the PDF's
// page count tells whether it fits; below the smallest scale the text gets too small, so only page one is kept.
export async function fitToOnePage(print: PrintAt): Promise<Buffer> {
  for (const scale of FIT_SCALES) {
    const pdf = await print(scale);
    if (pdfPageCount(pdf) <= 1) return pdf;
  }
  return print(FIT_SCALES.at(-1)!, true);
}
