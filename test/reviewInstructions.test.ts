import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const REVIEW_FILE = path.join(ROOT, 'REVIEW.md');
const CLAUDE_FILE = path.join(ROOT, 'CLAUDE.md');
const MAX_BYTES = 150_000;
const MAX_LINKS = 64;
const CODE_SPAN = /`([^`\s]+)`/g;
const MARKDOWN_LINK = /\]\(/g;
const FILE_EXTENSION = /\.(md|ts|tsx|css|json|yml|yaml|js)$/;
const PLACEHOLDER = /[*<>{}]/;
const REPO_PREFIXES = ['src/', 'test/', 'docs/', 'claude-plugin/', '.agents/', '.github/', 'scripts/'];
const ADR_REFERENCE = /ADR-(\d{3})/g;
const ADR_FOLDER = path.join(ROOT, 'docs', 'adr');

const review = fs.readFileSync(REVIEW_FILE, 'utf8');
const rootEntries = new Set(fs.readdirSync(ROOT));

function looksLikePath(token: string): boolean {
  return (token.includes('/') || FILE_EXTENSION.test(token)) && !PLACEHOLDER.test(token);
}

function isRepoPath(token: string): boolean {
  return REPO_PREFIXES.some((prefix) => token.startsWith(prefix)) || rootEntries.has(token);
}

function namedRepoPaths(text: string): string[] {
  const tokens = [...text.matchAll(CODE_SPAN)].map((match) => match[1]);
  return [...new Set(tokens.filter((token) => looksLikePath(token) && isRepoPath(token)))];
}

test('every repo path named in REVIEW.md exists', () => {
  const paths = namedRepoPaths(review);
  assert.ok(paths.length > 10, 'REVIEW.md should point to the sources of its rules');
  const missing = paths.filter((name) => !fs.existsSync(path.join(ROOT, name)));
  assert.deepEqual(missing, [], 'REVIEW.md names paths that do not exist');
});

test('every ADR named in REVIEW.md exists', () => {
  const numbers = [...new Set([...review.matchAll(ADR_REFERENCE)].map((match) => match[1]))];
  assert.ok(numbers.length > 0, 'REVIEW.md should name the ADRs behind its rules');
  const adrFiles = fs.readdirSync(ADR_FOLDER);
  const missing = numbers.filter((number) => !adrFiles.some((file) => file.startsWith(`${number}-`)));
  assert.deepEqual(missing, [], 'REVIEW.md names ADRs that do not exist');
});

test('REVIEW.md stays within the limits of Claude Code Review', () => {
  assert.ok(Buffer.byteLength(review) < MAX_BYTES, `REVIEW.md must stay under ${MAX_BYTES} bytes`);
  const links = review.match(MARKDOWN_LINK)?.length ?? 0;
  assert.ok(links <= MAX_LINKS, `REVIEW.md has ${links} links, at most ${MAX_LINKS} are read`);
});

test('CLAUDE.md imports AGENTS.md and points to REVIEW.md', () => {
  const claude = fs.readFileSync(CLAUDE_FILE, 'utf8');
  assert.match(claude, /^@AGENTS\.md$/m);
  assert.match(claude, /`REVIEW\.md`/);
  assert.doesNotMatch(claude, /@REVIEW\.md/, 'an import would load the review rules into every session');
});
