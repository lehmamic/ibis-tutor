import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKIPPED_FOLDERS = new Set([
  'node_modules',
  '.agents',
  '.claude',
  '.git',
  'out',
  'dist',
  'release',
  'prototype',
  'reference',
  'fixtures',
  'superpowers',
]);
const FENCED_CODE = /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm;
const INLINE_CODE = /`[^`\n]*`/g;
const MARKDOWN_LINK = /\]\(([^()\s]+)(?:\s+"[^"]*")?\)/g;
const HEADING = /^#{1,6}\s+(.+?)\s*#*\s*$/gm;
const EXTERNAL = /^[a-z][a-z0-9+.-]*:/i;
const SLUG_DROPPED = /[^\p{L}\p{N}\s_-]/gu;

function markdownFiles(folder: string): string[] {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : markdownFiles(full);
    return entry.name.endsWith('.md') ? [full] : [];
  });
}

function withoutCode(text: string): string {
  return text.replace(FENCED_CODE, '').replace(INLINE_CODE, '');
}

function slugOf(heading: string): string {
  return heading
    .replace(/`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .toLowerCase()
    .replace(SLUG_DROPPED, '')
    .trim()
    .replace(/\s/g, '-');
}

function anchorsOf(file: string): Set<string> {
  const text = fs.readFileSync(file, 'utf8').replace(FENCED_CODE, '');
  const seen = new Map<string, number>();
  const anchors = new Set<string>();
  for (const [, heading] of text.matchAll(HEADING)) {
    const slug = slugOf(heading);
    const count = seen.get(slug) ?? 0;
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
    seen.set(slug, count + 1);
  }
  return anchors;
}

function relativeLinks(file: string): string[] {
  const text = withoutCode(fs.readFileSync(file, 'utf8'));
  return [...text.matchAll(MARKDOWN_LINK)].map((match) => match[1]).filter((target) => !EXTERNAL.test(target));
}

function brokenLinksOf(file: string): string[] {
  return relativeLinks(file).flatMap((link) => {
    const [target, anchor] = link.split('#');
    const targetFile = target ? path.resolve(path.dirname(file), decodeURIComponent(target)) : file;
    const where = `${path.relative(ROOT, file)} → ${link}`;
    if (!fs.existsSync(targetFile)) return [`${where} (missing file)`];
    if (!anchor || !targetFile.endsWith('.md')) return [];
    return anchorsOf(targetFile).has(anchor.toLowerCase()) ? [] : [`${where} (missing heading)`];
  });
}

test('the slug of a heading follows the rule of GitHub', () => {
  assert.equal(slugOf('Mediator and behaviors'), 'mediator-and-behaviors');
  assert.equal(slugOf('Subject workspace (`teach`)'), 'subject-workspace-teach');
  assert.equal(slugOf('Ibis: episodes, memory & events'), 'ibis-episodes-memory--events');
  assert.equal(slugOf('Über «Fächer»'), 'über-fächer');
});

test('every relative link in the Markdown documents points to an existing file and heading', () => {
  const files = markdownFiles(ROOT);
  assert.ok(files.length > 10, 'the repo should hold Markdown documents');
  assert.deepEqual(files.flatMap(brokenLinksOf), []);
});
