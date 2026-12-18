import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { NOT_READABLE, readReleasedFile } from './readFileTool.ts';

const unixOnly = { skip: process.platform === 'win32' };
const macOnly = { skip: process.platform !== 'darwin' };
const SECRET = 'violet-otter';
const ONE_PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function world() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-read-')));
  const at = (...names: string[]) => path.join(root, ...names);
  for (const dir of ['kids/kim/material', 'kids/kim-2', 'store/material', 'login', 'scratch'])
    fs.mkdirSync(at(dir), { recursive: true });
  fs.writeFileSync(at('kids/kim/material/words.txt'), 'le chien');
  fs.writeFileSync(at('kids/kim-2/words.txt'), SECRET);
  fs.writeFileSync(at('login/auth.json'), SECRET);
  fs.writeFileSync(at('store/material/SKILL.md'), 'Read it well.');
  fs.writeFileSync(at('kids/kim/scan.png'), Buffer.from(ONE_PIXEL, 'base64'));
  fs.symlinkSync(at('kids/kim-2/words.txt'), at('kids/kim/link.txt'));
  fs.symlinkSync(at('kids/kim-2'), at('kids/kim/linked'));
  const both = { kid: at('kids/kim'), store: at('store'), scratch: at('scratch') };
  return { at, both };
}

const refused = { contentItems: [{ type: 'inputText', text: NOT_READABLE }], success: false };
const textAnswer = (text: string) => ({ contentItems: [{ type: 'inputText', text }], success: true });

test('a file of the child is read by a relative and an absolute path, a skill by its path', unixOnly, async () => {
  const { at, both } = world();
  for (const file of ['material/words.txt', at('kids/kim/material/words.txt')])
    assert.deepEqual(await readReleasedFile({ path: file }, both), textAnswer('le chien'));
  assert.deepEqual(await readReleasedFile({ path: at('store/material/SKILL.md') }, both), textAnswer('Read it well.'));
});

test('everything else gets the same answer as a file that does not exist', unixOnly, async () => {
  const { at, both } = world();
  const closed = [
    '../kim-2/words.txt',
    at('kids/kim-2/words.txt'),
    at('kids/KIM-2/words.txt'),
    at('kids/kim/material/../../kim-2/words.txt'),
    'link.txt',
    'linked/words.txt',
    at('login/auth.json'),
    '/etc/hosts',
    'file:///etc/hosts',
    'missing.txt',
    'material',
    '.',
    '',
  ];
  for (const file of closed) assert.deepEqual(await readReleasedFile({ path: file }, both), refused, file);
  assert.deepEqual(await readReleasedFile({ path: 7 }, both), refused);
});

test('only the folders of the call are open', unixOnly, async () => {
  const { at, both } = world();
  const { kid, store, scratch } = both;
  assert.deepEqual(await readReleasedFile({ path: at('kids/kim/material/words.txt') }, { store, scratch }), refused);
  assert.deepEqual(await readReleasedFile({ path: at('store/material/SKILL.md') }, { kid, scratch }), refused);
});

test('a picture comes back as a picture, a file with binary content not at all', unixOnly, async () => {
  const { at, both } = world();
  fs.writeFileSync(at('kids/kim/data.bin'), Buffer.from([1, 0, 2]));
  const { contentItems } = await readReleasedFile({ path: 'scan.png' }, both);
  assert.deepEqual(contentItems, [{ type: 'inputImage', imageUrl: `data:image/png;base64,${ONE_PIXEL}` }]);
  assert.deepEqual(await readReleasedFile({ path: 'data.bin' }, both), refused);
});

const pdfOf = (pages: number): string => {
  const kids = Array.from({ length: pages }, (_, i) => `${i + 3} 0 R`).join(' ');
  const page = '<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 600]>>';
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${kids}]/Count ${pages}>>`];
  for (let i = 0; i < pages; i++) objects.push(page);
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = body.length;
    body += `${i + 1} 0 obj${object}endobj\n`;
    return String(offset).padStart(10, '0');
  });
  const table = offsets.map((offset) => `${offset} 00000 n \n`).join('');
  const size = objects.length + 1;
  return `${body}xref\n0 ${size}\n0000000000 65535 f \n${table}trailer<</Size ${size}/Root 1 0 R>>\nstartxref\n${body.length}\n%%EOF`;
};

const heightOf = (imageUrl: string): number => Buffer.from(imageUrl.split(',')[1], 'base64').readUInt32BE(20);

test('a PDF comes back as one picture per page, the first ten or the wanted ones', macOnly, async () => {
  const { at, both } = world();
  fs.writeFileSync(at('kids/kim/book.pdf'), pdfOf(12));
  const read = async (pages?: string) => {
    const { contentItems } = await readReleasedFile({ path: 'book.pdf', pages }, both);
    const [note, ...pictures] = contentItems;
    return { note: note.type === 'inputText' && note.text, pictures };
  };
  const first = await read();
  assert.match(String(first.note), /has 12 pages.* 1, 2, 3, 4, 5, 6, 7, 8, 9, 10\./);
  assert.equal(first.pictures.length, 10);
  const [picture] = first.pictures;
  assert.equal(picture.type === 'inputImage' && heightOf(picture.imageUrl), 1600);
  assert.match(String((await read('11-20')).note), /pages 11, 12\./);
  assert.match(String((await read('3')).note), /pages 3\./);
  assert.match(String((await read('40')).note), /does not have these pages/);
  assert.deepEqual(fs.readdirSync(both.scratch), []);
});

test('a broken PDF cannot be read', macOnly, async () => {
  const { at, both } = world();
  fs.writeFileSync(at('kids/kim/book.pdf'), 'no pdf');
  assert.deepEqual(await readReleasedFile({ path: 'book.pdf' }, both), refused);
});

function noisyPicture(side: number): Buffer {
  const header = Buffer.alloc(54);
  const pixels = randomBytes(side * side * 4);
  header.write('BM');
  header.writeUInt32LE(header.length + pixels.length, 2);
  header.writeUInt32LE(header.length, 10);
  header.writeUInt32LE(40, 14);
  header.writeInt32LE(side, 18);
  header.writeInt32LE(side, 22);
  header.writeUInt16LE(1, 26);
  header.writeUInt16LE(32, 28);
  return Buffer.concat([header, pixels]);
}

test('a large photo comes back smaller, as JPG', macOnly, async () => {
  const { at, both } = world();
  fs.writeFileSync(at('noise.bmp'), noisyPicture(2000));
  execFileSync('/usr/bin/sips', ['-s', 'format', 'png', at('noise.bmp'), '--out', at('kids/kim/photo.png')]);
  const { contentItems } = await readReleasedFile({ path: 'photo.png' }, both);
  const url = contentItems[0].type === 'inputImage' ? contentItems[0].imageUrl : '';
  assert.match(url, /^data:image\/jpeg;base64,\/9j/);
  fs.writeFileSync(at('answer.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  const size = execFileSync('/usr/bin/sips', ['-g', 'pixelWidth', at('answer.jpg')], { encoding: 'utf8' });
  assert.match(size, /pixelWidth: 1600/);
  assert.ok(fs.statSync(at('answer.jpg')).size < fs.statSync(at('kids/kim/photo.png')).size);
  assert.deepEqual(fs.readdirSync(both.scratch), []);
});

test('a HEIC photo comes back as JPG', macOnly, async () => {
  const { at, both } = world();
  execFileSync('/usr/bin/sips', ['-s', 'format', 'heic', at('kids/kim/scan.png'), '--out', at('kids/kim/photo.HEIC')]);
  const { contentItems } = await readReleasedFile({ path: 'photo.HEIC' }, both);
  assert.match(contentItems[0].type === 'inputImage' ? contentItems[0].imageUrl : '', /^data:image\/jpeg;base64,\/9j/);
  assert.deepEqual(fs.readdirSync(both.scratch), []);
});
