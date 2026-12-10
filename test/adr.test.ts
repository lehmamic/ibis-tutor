import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const ADR_DIR = path.resolve(import.meta.dirname, '..', 'docs', 'adr');
const RECORD_FILE = /^(\d{3})-[a-z0-9-]+\.md$/;
const TEMPLATE_FILE = '000-template.md';
const INDEX_FILE = 'index.md';
const SECTIONS = ['Status', 'Context', 'Decision', 'Consequences'];
const STATUS = /^(Proposed|Accepted|Deprecated|Superseded by \[ADR-(\d{3})\]\((\d{3}-[a-z0-9-]+\.md)\))$/;
const DASHES = /[–—]/;

interface AdrRecord {
  title: string;
  status: string;
}

function linesOutsideCodeBlocks(text: string): string[] {
  const lines: string[] = [];
  let inFence = false;
  for (const line of text.split('\n')) {
    if (line.trimStart().startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) lines.push(line);
  }
  return lines;
}

function splitSections(lines: string[]): { preamble: string[]; sections: { heading: string; body: string[] }[] } {
  const preamble: string[] = [];
  const sections: { heading: string; body: string[] }[] = [];
  for (const line of lines) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) sections.push({ heading: heading[1].trim(), body: [] });
    else if (sections.length > 0) sections[sections.length - 1].body.push(line);
    else preamble.push(line);
  }
  return { preamble, sections };
}

function nonBlank(lines: string[]): string[] {
  return lines.map((line) => line.trim()).filter((line) => line !== '');
}

function checkSupersededLink(file: string, status: string, existingFiles: string[]): string[] {
  const link = STATUS.exec(status);
  const [linkedNumber, linkedFile] = [link?.[2], link?.[3]];
  if (!linkedNumber || !linkedFile) return [];
  const problems: string[] = [];
  if (!linkedFile.startsWith(`${linkedNumber}-`)) {
    problems.push(`${file}: Superseded by ADR-${linkedNumber} links to ${linkedFile}`);
  }
  if (!existingFiles.includes(linkedFile))
    problems.push(`${file}: Superseded by links to ${linkedFile}, which does not exist`);
  return problems;
}

function checkAdr(
  file: string,
  text: string,
  existingFiles: string[] = [file],
): { problems: string[]; record?: AdrRecord } {
  const problems: string[] = [];
  const number = RECORD_FILE.exec(file)?.[1];
  if (!number) return { problems: [`${file}: the file name must be NNN-<slug>.md`] };
  if (DASHES.test(text)) problems.push(`${file}: has an em or en dash`);

  const { preamble, sections } = splitSections(linesOutsideCodeBlocks(text));
  const [titleLine, ...restOfPreamble] = nonBlank(preamble);
  const title = new RegExp(`^# ADR-${number}: (.+)$`).exec(titleLine ?? '')?.[1];
  if (!title) problems.push(`${file}: the first line must be "# ADR-${number}: <Title>"`);
  if (restOfPreamble.length > 0) problems.push(`${file}: nothing may stand between the title and "## Status"`);

  const headings = sections.map((section) => section.heading);
  if (headings.join('|') !== SECTIONS.join('|')) {
    problems.push(`${file}: the sections must be exactly ${SECTIONS.join(', ')}, found ${headings.join(', ')}`);
    return { problems };
  }

  const [status, context, decision, consequences] = sections.map((section) => nonBlank(section.body));
  if (status.length !== 1 || !STATUS.test(status[0])) {
    problems.push(`${file}: Status must be one line: Proposed, Accepted, Deprecated or Superseded by [ADR-NNN](...)`);
  } else problems.push(...checkSupersededLink(file, status[0], existingFiles));
  if (context.length === 0) problems.push(`${file}: Context is empty`);
  if (!decision[0]?.startsWith('We will ')) problems.push(`${file}: Decision must start with "We will"`);
  if (consequences.length === 0) problems.push(`${file}: Consequences is empty`);

  return { problems, record: title && status.length === 1 ? { title, status: status[0] } : undefined };
}

function indexRows(text: string): Map<string, AdrRecord> {
  const rows = new Map<string, AdrRecord>();
  for (const line of text.split('\n')) {
    const cells = /^\| \[ADR-(\d{3})\]\([^)]+\) \| (.+) \| (.+) \|$/.exec(line.trim());
    if (!cells) continue;
    const status = /^!\[([^\]]+)\]\(.+\)$/.exec(cells[3])?.[1] ?? cells[3];
    rows.set(cells[1], { title: cells[2], status });
  }
  return rows;
}

function plainStatus(status: string): string {
  return status.replace(/\[(ADR-\d{3})\]\([^)]+\)/, '$1');
}

test('every ADR follows the template of the adr skill and is listed in the index', () => {
  const allFiles = fs.readdirSync(ADR_DIR);
  const files = allFiles.filter((file) => file.endsWith('.md') && file !== TEMPLATE_FILE && file !== INDEX_FILE).sort();
  assert.ok(files.length > 0);
  const index = indexRows(fs.readFileSync(path.join(ADR_DIR, INDEX_FILE), 'utf8'));
  const problems: string[] = [];

  for (const file of files) {
    const result = checkAdr(file, fs.readFileSync(path.join(ADR_DIR, file), 'utf8'), allFiles);
    problems.push(...result.problems);
    const number = RECORD_FILE.exec(file)?.[1];
    if (!number) continue;
    const row = index.get(number);
    if (!row) problems.push(`index.md: has no row for ADR-${number}`);
    else if (result.record) {
      if (row.title !== result.record.title) problems.push(`index.md: the title of ADR-${number} differs from ${file}`);
      if (row.status !== plainStatus(result.record.status)) {
        problems.push(`index.md: the status of ADR-${number} differs from ${file}`);
      }
    }
  }
  for (const number of index.keys()) {
    if (!files.some((file) => file.startsWith(`${number}-`))) problems.push(`index.md: ADR-${number} has no file`);
  }
  assert.deepEqual(problems, []);
});

const GOOD = `# ADR-009: Use one thing

## Status

Accepted

## Context

Why it was needed.

## Decision

We will use one thing.

## Consequences

- It follows.
`;

test('the ADR check accepts a record in the template shape', () => {
  assert.deepEqual(checkAdr('009-use-one-thing.md', GOOD), {
    problems: [],
    record: { title: 'Use one thing', status: 'Accepted' },
  });
});

test('the ADR check accepts a superseded status with a link', () => {
  const text = GOOD.replace('Accepted', 'Superseded by [ADR-010](010-use-another-thing.md)');
  assert.deepEqual(
    checkAdr('009-use-one-thing.md', text, ['009-use-one-thing.md', '010-use-another-thing.md']).problems,
    [],
  );
});

test('the ADR check reports a superseded link whose number and file do not match or whose file is missing', () => {
  const text = GOOD.replace('Accepted', 'Superseded by [ADR-010](011-use-another-thing.md)');
  const problems = checkAdr('009-use-one-thing.md', text, ['009-use-one-thing.md']).problems;
  assert.equal(problems.length, 2, problems.join('; '));
});

test('the ADR check reports a file name that is not NNN-<slug>.md', () => {
  assert.match(checkAdr('use-one-thing.md', GOOD).problems.join('; '), /file name must be/);
});

test('the ADR check finds what breaks the template', () => {
  const cases: [string, string, RegExp][] = [
    ['metadata line', GOOD.replace('## Status', '- **Date:** 2026-12-08\n\n## Status'), /between the title/],
    ['wrong number', GOOD.replace('ADR-009', 'ADR-007'), /first line/],
    ['extra section', `${GOOD}\n## Amendment\n\nMore.\n`, /sections must be exactly/],
    ['status with more text', GOOD.replace('\nAccepted\n', '\nAccepted, amended by ADR-010\n'), /Status must be/],
    ['decision not in we will form', GOOD.replace('We will use', 'We use'), /We will/],
    ['dash', GOOD.replace('It follows.', 'It follows – always.'), /dash/],
  ];
  for (const [name, text, expected] of cases) {
    const { problems } = checkAdr('009-use-one-thing.md', text);
    assert.ok(
      problems.some((problem) => expected.test(problem)),
      `${name}: ${problems.join('; ')}`,
    );
  }
});

test('the ADR check ignores headings inside code blocks', () => {
  const text = GOOD.replace('- It follows.', '- It follows.\n\n```md\n## Not a section\n```');
  assert.deepEqual(checkAdr('009-use-one-thing.md', text).problems, []);
});
