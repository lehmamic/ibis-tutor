import fs from 'node:fs/promises';
import path from 'node:path';

export const MATHS = 'solve-math-rigorously';
export const TEACH = 'teach';

type LeftOut = Record<string, string>;

const LOADED_BY_THE_SKILL = 'the maths skill loads it by itself in the modes Ibis uses';
const MODE_NOT_USED = 'belongs to a mode or script Ibis does not use';
const FIGURES_ARE_DATA = 'figures are templates and values, not pictures from a script (ADR-015)';
const CONTENT_FROM_THE_APP = 'tasks and worksheets come from approved material through the app';

export const MATHS_LEFT_OUT: { modes: LeftOut; playbooks: LeftOut; scripts: LeftOut; others: LeftOut } = {
  modes: {
    'worked-solution': 'a whole solution is shown by the app after the task',
    worksheet: CONTENT_FROM_THE_APP,
    'parent-teacher': 'Ibis talks to the child, not to the parents or the teacher',
  },
  playbooks: {
    'problem-mapping-playbook.md': LOADED_BY_THE_SKILL,
    'method-selection-playbook.md': LOADED_BY_THE_SKILL,
    'solver-loop-playbook.md': LOADED_BY_THE_SKILL,
    'claude-surface-playbook.md': LOADED_BY_THE_SKILL,
    'teaching-playbook.md': LOADED_BY_THE_SKILL,
    'primary-school-playbook.md': LOADED_BY_THE_SKILL,
    'diagnostic-playbook.md': LOADED_BY_THE_SKILL,
    'proof-playbook.md': MODE_NOT_USED,
    'practice-playbook.md': MODE_NOT_USED,
    'lesson-playbook.md': LOADED_BY_THE_SKILL,
    'mastery-playbook.md': MODE_NOT_USED,
    'visualization-playbook.md': MODE_NOT_USED,
  },
  scripts: {
    'math_visualize.py': FIGURES_ARE_DATA,
    'math_table.py': FIGURES_ARE_DATA,
    'math_manipulatives.py': FIGURES_ARE_DATA,
    'run_validation_suite.py': 'tests the maths skill itself, for its authors',
  },
  others: {
    'README.md': 'describes the maths skill for people who install it',
    LICENSE: 'the license of the maths skill, not an instruction',
  },
};

export const TEACH_FILES: Record<string, string[]> = {
  'MISSION.md': ['`MISSION.md`', '`get_workspace`'],
  'RESOURCES.md': ['`RESOURCES.md`', '`list_sources`'],
  'NOTES.md': ['`NOTES.md`', '`add_note`'],
  'learning-records/*.md': ['`list_learning_records`'],
  'lessons/*.html': ['`request_lesson`', '`show_lesson`'],
  'reference/*.html': ['reference sheets'],
  'assets/*': ['`./assets/`'],
  'MISSION-FORMAT.md': ['`propose_mission`'],
  'RESOURCES-FORMAT.md': ['`annotate_source`', '`note_gap`'],
  'LEARNING-RECORD-FORMAT.md': ['`add_learning_record`'],
};

export const TEACH_TERMS: { term: string; file: string; inIbis: string[] }[] = [
  { term: 'Glossaries', file: 'SKILL.md', inIbis: ['`list_glossary`', '`add_term`'] },
  { term: '**community**', file: 'SKILL.md', inIbis: ['| Community |'] },
  { term: 'retrieval practice', file: 'SKILL.md', inIbis: ['retrieval practice'] },
  { term: 'Spacing', file: 'SKILL.md', inIbis: ['spacing'] },
  { term: 'Interleaving', file: 'SKILL.md', inIbis: ['interleaving'] },
  { term: '## Gaps', file: 'RESOURCES-FORMAT.md', inIbis: ['`## Gaps`', '`note_gap`'] },
  { term: 'superseded by', file: 'LEARNING-RECORD-FORMAT.md', inIbis: ['`supersedes`'] },
];

const unique = (names: string[]): string[] => [...new Set(names)].sort();

export type Comparison = { 'missing now': string[]; 'new, not mapped': string[]; 'named and left out': string[] };

export const NOTHING_OPEN: Comparison = { 'missing now': [], 'new, not mapped': [], 'named and left out': [] };

export function compareNames(named: string[], decided: string[], upstream: string[]): Comparison {
  const known = unique([...named, ...decided]);
  return {
    'missing now': known.filter((name) => !upstream.includes(name)),
    'new, not mapped': unique(upstream).filter((name) => !known.includes(name)),
    'named and left out': unique(decided).filter((name) => named.includes(name)),
  };
}

function found(names: string[], what: string): string[] {
  if (names.length === 0) throw new Error(`Found no ${what}: the text changed its form, adapt test/helpers`);
  return unique(names);
}

const captures = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1]);

function section(text: string, heading: string): string {
  const [, after = ''] = text.split(`\n## ${heading}\n`);
  return after.split('\n## ')[0];
}

export const modesOf = (skill: string): string[] =>
  found(captures(section(skill, 'Solver Operating Modes'), /^- `([^`]+)`/gm), 'modes in the maths skill');

export const workspaceEntriesOf = (skill: string): string[] =>
  found(captures(section(skill, 'Teaching Workspace'), /^- `(?:\.\/)?([^`]+)`/gm), 'workspace entries in teach');

const tableColumn = (text: string, heading: string): string => {
  const lines = text.split('\n');
  const head = lines.findIndex((line) => line.startsWith('|') && line.includes(`| ${heading} |`));
  if (head < 0) return '';
  const column = lines[head].split('|').findIndex((cell) => cell.trim() === heading);
  const rows = lines.slice(head + 2);
  const end = rows.findIndex((line) => !line.startsWith('|'));
  return (end < 0 ? rows : rows.slice(0, end)).map((row) => row.split('|')[column].trim()).join('\n');
};

const MODE_LIST = /\bmodes? ((?:`[a-z-]+`(?:, | and | or )?)+)/g;

export function modesNamedInSkill(text: string): string[] {
  return unique([
    ...captures(text, MODE_LIST).flatMap((list) => captures(list, /`([a-z-]+)`/g)),
    ...captures(text, /`([a-z-]+)` mode\b/g),
    ...captures(text, /in the words of `([a-z-]+)`/g),
    ...captures(tableColumn(text, 'Mode of the skill'), /^`([a-z-]+)`/gm),
  ]);
}

export const modesNamedInCode = (text: string): string[] =>
  [`«${MATHS}»`, `skill('${MATHS}')`].some((name) => text.includes(name))
    ? unique(captures(text, /\bmode ([a-z-]+)/g))
    : [];

export const playbooksNamed = (text: string): string[] => unique(captures(text, /([a-z-]+-playbook\.md)/g));

export const loosePlaybooks = (text: string): string[] =>
  text
    .replace(/[a-z-]+-playbook\.md/g, '')
    .split('\n')
    .filter((line) => /playbook/i.test(line));

export const scriptsNamed = (text: string): string[] =>
  unique(captures(text, /(?<![\w<>-]|https:\/\/\S*)([\w-]+\.(?:py|sh)|requirements\.txt)\b/g));

export const teachFilesNamed = (text: string): string[] =>
  unique(captures(text, /\b([A-Z][A-Z-]+\.md)\b/g)).filter((name) => name !== 'SKILL.md');

export async function folders(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export async function filesBelow(dir: string, leaveOut: string[] = []): Promise<string[]> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .filter((file) => !leaveOut.some((folder) => file.startsWith(`${folder}/`)))
    .sort();
}

export const teachNames = async (dir: string): Promise<string[]> => [
  ...(await filesBelow(dir, ['agents'])).filter((file) => file !== 'SKILL.md'),
  ...workspaceEntriesOf(await fs.readFile(path.join(dir, 'SKILL.md'), 'utf8')),
];

export const mathsNames = async (
  dir: string,
): Promise<{ modes: string[]; playbooks: string[]; scripts: string[]; others: string[] }> => ({
  modes: modesOf(await fs.readFile(path.join(dir, 'SKILL.md'), 'utf8')),
  playbooks: found(await filesBelow(path.join(dir, 'references')), 'playbooks in the maths skill'),
  scripts: found(await filesBelow(path.join(dir, 'scripts')), 'scripts in the maths skill'),
  others: (await filesBelow(dir, ['references', 'scripts', 'agents', '.venv'])).filter((file) => file !== 'SKILL.md'),
});

export type Update = { skill: string; before: string; after: string };

export const updateLog = (vendored: string): Update[] =>
  section(vendored, 'Update log')
    .split('\n')
    .filter((line) => /^\| \d{4}-\d{2}-\d{2} \|/.test(line))
    .map((line) => line.split('|').map((cell) => cell.trim().replaceAll('`', '')))
    .map(([, , skill, before, after]) => ({ skill, before, after }));
