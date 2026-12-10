// pdfPages.test.ts – A PDF counts its pages.
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('a PDF counts its pages, so many pages get more time and room', async () => {
  const { pdfPages } = await import('./pdfPages.ts');
  const pdf = (n: number) =>
    Buffer.from(
      '%PDF-1.4\n' +
        '1 0 obj << /Type /Pages /Count ' +
        n +
        ' >>\n' +
        Array.from({ length: n }, () => '<< /Type /Page /Parent 1 0 R >>').join('\n'),
    );
  assert.equal(pdfPages(pdf(12)), 12);
  assert.equal(
    pdfPages(
      Buffer.from(
        '%PDF-1.4\n<< /Linearized 1 >>\n<< /Count 7 /Kids [3 0 R] /Type /Pages >>\n<< /Type /Page >>\ntrailer << /Prev 1234 >>',
      ),
    ),
    7,
  ); // the page tree says it
  assert.equal(pdfPages(Buffer.from('%PDF-1.5\n<< /Type /ObjStm /N 40 >> stream ... << /Type /Page >>')), 10); // packed away: a guess
  assert.equal(pdfPages(Buffer.from('%PDF-1.4\n<< /Type /Page >>\ntrailer << /Prev 1234 >>')), 10); // changed later: may hide pages
  assert.equal(pdfPages(Buffer.alloc(0)), 10); // nothing readable
});
