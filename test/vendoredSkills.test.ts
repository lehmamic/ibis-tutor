import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import {
  compareNames,
  filesBelow,
  folders,
  loosePlaybooks,
  MATHS,
  MATHS_LEFT_OUT,
  mathsNames,
  modesNamedInCode,
  modesNamedInSkill,
  NOTHING_OPEN,
  playbooksNamed,
  scriptsNamed,
  TEACH,
  TEACH_FILES,
  TEACH_TERMS,
  teachFilesNamed,
  teachNames,
  updateLog,
} from './helpers/vendoredSkills.ts';

const repo = path.resolve(import.meta.dirname, '..');
const ownDir = path.join(repo, 'skills');
const vendoredDir = path.join(repo, '.agents/skills');
const mainDir = path.join(repo, 'src/main');

type Text = { file: string; text: string };

const readAll = (dir: string, files: string[]): Promise<Text[]> =>
  Promise.all(files.map(async (file) => ({ file, text: await fs.readFile(path.join(dir, file), 'utf8') })));

const ownTexts = await readAll(
  ownDir,
  (await filesBelow(ownDir)).filter(
    (file) =>
      file.includes('/') &&
      /\.(md|json)$/.test(file) &&
      !file.includes('/evals/files/') &&
      !file.includes('/references/'),
  ),
);
const ownSkills = ownTexts.filter(({ file }) => file.endsWith('/SKILL.md'));
const mainTexts = await readAll(
  mainDir,
  (await filesBelow(mainDir)).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts')),
);
const agentTexts = mainTexts.filter(({ file }) => file.startsWith('infrastructure/agents/'));
const teachInIbis = await fs.readFile(path.join(ownDir, 'teach-in-ibis/SKILL.md'), 'utf8');

const names = (texts: Text[], extract: (text: string) => string[]): string[] =>
  texts.flatMap(({ text }) => extract(text));

test('the comparison lists what is missing, what is new and what is listed twice', () => {
  assert.deepEqual(compareNames(['a', 'gone'], ['b', 'a', 'old'], ['a', 'b', 'fresh']), {
    'missing now': ['gone', 'old'],
    'new, not mapped': ['fresh'],
    'named and left out': ['a'],
  });
  assert.deepEqual(compareNames(['a'], ['b'], ['b', 'a']), NOTHING_OPEN);
});

test('modes, playbooks and scripts are found in every way our skills and prompts write them', () => {
  const skill = [
    'Use its mode `one` and the modes `two`, `three` and `four`, in the words of `five`; the `six` mode.',
    'The mode `seven` with `say`.',
    '| Moment | Mode of the skill |',
    '|---|---|',
    '| A tip | `eight`: only `next_round` |',
  ].join('\n');
  assert.deepEqual(modesNamedInSkill(skill), ['eight', 'five', 'four', 'one', 'seven', 'six', 'three', 'two']);
  assert.deepEqual(modesNamedInCode(`with «${MATHS}» in the mode diagnostic.`), ['diagnostic']);
  assert.deepEqual(modesNamedInCode("follow «${w.skill('" + MATHS + "')}» (mode lesson)"), ['lesson']);
  assert.deepEqual(modesNamedInCode('a mode nobody knows'), []);
  assert.deepEqual(playbooksNamed('`proof-playbook.md`'), ['proof-playbook.md']);
  assert.deepEqual(loosePlaybooks('`proof-playbook.md`\nits proof playbook'), ['its proof playbook']);
  assert.deepEqual(scriptsNamed('`math_x.py`, run.sh, <script>.py and requirements.txt'), [
    'math_x.py',
    'requirements.txt',
    'run.sh',
  ]);
  assert.deepEqual(scriptsNamed('curl https://agent.example/cli/install.sh | bash'), []);
});

test('every mode, playbook, script and other file of the maths skill is named by us or left out, and what we name exists', async () => {
  const upstream = await mathsNames(path.join(vendoredDir, MATHS));
  const named = {
    modes: [...names(ownSkills, modesNamedInSkill), ...names(mainTexts, modesNamedInCode)],
    playbooks: names(ownTexts, playbooksNamed),
    scripts: names([...ownTexts, ...agentTexts], scriptsNamed),
  };
  assert.deepEqual(
    {
      modes: compareNames(named.modes, Object.keys(MATHS_LEFT_OUT.modes), upstream.modes),
      playbooks: compareNames(named.playbooks, Object.keys(MATHS_LEFT_OUT.playbooks), upstream.playbooks),
      scripts: compareNames(named.scripts, Object.keys(MATHS_LEFT_OUT.scripts), upstream.scripts),
      others: compareNames([], Object.keys(MATHS_LEFT_OUT.others), upstream.others),
    },
    { modes: NOTHING_OPEN, playbooks: NOTHING_OPEN, scripts: NOTHING_OPEN, others: NOTHING_OPEN },
  );
});

test('our skills name a playbook by its file, so the test above can see it', () => {
  const loose = ownSkills.flatMap(({ file, text }) => loosePlaybooks(text).map((line) => `${file}: ${line}`));
  assert.deepEqual(loose, []);
});

test('every file and workspace entry of teach is mapped, and everything mapped exists', async () => {
  const upstream = await teachNames(path.join(vendoredDir, TEACH));
  assert.deepEqual(compareNames([], Object.keys(TEACH_FILES), upstream), NOTHING_OPEN);
  const gone = names(ownTexts, teachFilesNamed).filter((name) => !upstream.includes(name));
  assert.deepEqual(gone, [], 'our skills name files teach no longer has');
});

test('every term of teach we map exists in teach, and teach-in-ibis says where it lives in Ibis', async () => {
  const missingInTeach: string[] = [];
  for (const { term, file } of TEACH_TERMS) {
    const text = await fs.readFile(path.join(vendoredDir, TEACH, file), 'utf8');
    if (!text.includes(term)) missingInTeach.push(`${file}: ${term}`);
  }
  const inIbis = [...Object.values(TEACH_FILES), ...TEACH_TERMS.map((entry) => entry.inIbis)].flat();
  assert.deepEqual(
    { 'missing in teach': missingInTeach, 'missing in teach-in-ibis': inIbis.filter((w) => !teachInIbis.includes(w)) },
    { 'missing in teach': [], 'missing in teach-in-ibis': [] },
  );
});

test('every skill our skills and prompts name exists', async () => {
  const available = [...(await folders(ownDir)), ...(await folders(vendoredDir))];
  const wording = await fs.readFile(path.join(mainDir, 'application/abstractions/IAgentWording.ts'), 'utf8');
  const named = [
    ...names(ownTexts, (text) => [...text.matchAll(/skill `([a-z-]+)`/g)].map((match) => match[1])),
    ...names(mainTexts, (text) => [...text.matchAll(/skill «([a-z-]+)»/g)].map((match) => match[1])),
    ...[...wording.matchAll(/\| '([a-z-]+)'/g)].map((match) => match[1]),
  ];
  assert.ok(named.includes(MATHS) && named.includes(TEACH));
  assert.deepEqual(compareNames(named, [], available)['missing now'], []);
});

test('no skill, prompt or recorded order names a skill with the old plugin prefix', async () => {
  const skills = [...(await folders(ownDir)), ...(await folders(vendoredDir))];
  const prefixed = new RegExp(`ibis:(${skills.join('|')})\\b`);
  const fixture = path.join(repo, 'test/fixtures/agentOrders.json');
  const allOwn = await readAll(ownDir, await filesBelow(ownDir));
  const texts = [...allOwn, ...mainTexts, { file: fixture, text: await fs.readFile(fixture, 'utf8') }];
  assert.deepEqual(
    texts.filter(({ text }) => prefixed.test(text)).map(({ file }) => file),
    [],
  );
});

test('the folders, skills-lock.json and the update log in VENDORED.md agree', async () => {
  const lock = JSON.parse(await fs.readFile(path.join(repo, 'skills-lock.json'), 'utf8')) as {
    skills: Record<string, { commit: string }>;
  };
  const log = updateLog(await fs.readFile(path.join(ownDir, 'VENDORED.md'), 'utf8'));
  const skills = await folders(vendoredDir);
  assert.deepEqual(Object.keys(lock.skills).sort(), skills);
  for (const skill of skills) {
    const rows = log.filter((row) => row.skill === skill);
    assert.ok(rows.length > 0, `${skill} has no row in the update log`);
    assert.match(rows[0].after, /^[0-9a-f]{7,40}$/);
    assert.ok(
      lock.skills[skill].commit.startsWith(rows[0].after),
      `the newest row of ${skill} in the update log is ${rows[0].after}, skills-lock.json has ${lock.skills[skill].commit}`,
    );
    rows
      .slice(1)
      .forEach((older, index) => assert.equal(rows[index].before, older.after, `${skill}: a gap in the log`));
  }
});
