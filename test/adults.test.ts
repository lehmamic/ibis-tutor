import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { Profile, Subject } from '../src/shared/views/kids.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

const home = await useTempIbisHome('ibis-adults-');
delete process.env.IBIS_TUTOR_MODEL;

const bin = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-fake-claude-'));
const answer = {
  title: 'Zehntel',
  subject: 'ma',
  topics: ['Dezimalzahlen'],
  summary: 'Stellenwerte',
  kind: 'textbook',
  words: [{ question: 'Zehntel', answer: 'z' }],
  stumblingBlocks: [],
  goals: [],
  tasks: [
    {
      topic: 'Dezimalzahlen',
      level: 1,
      kind: 'number',
      question: ['Wie viele Zehntel hat 0.4?'],
      solutions: ['4'],
      explain: '',
      hint: '',
      check: { way: 'secondWay', result: '4' },
    },
  ],
};
await fs.writeFile(
  path.join(bin, 'claude'),
  `#!/bin/sh\necho "$@" > "${bin}/args"\ncat <<'JSON'\n${JSON.stringify({ type: 'result', is_error: false, result: JSON.stringify(answer) })}\nJSON\n`,
  { mode: 0o755 },
);
process.env.PATH = bin + path.delimiter + process.env.PATH;

const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const settings = await import('../src/main/infrastructure/settings/settings.ts');
const jobs = await import('./fakes/jobs.ts');
const adult = await import('../src/main/infrastructure/kids/adultProfile.ts');
const { newSubjectName } = await import('../src/main/domain/material/newSubjectName.ts');

const KID = 'sam-adults';
async function setUp() {
  await fs.rm(storage.kidFolder(KID), { recursive: true, force: true });
  await storage.writeKidFile(KID, 'profile.json', {
    id: KID,
    nickname: 'Sam',
    avatar: '🦉',
    age: 40,
    grade: '',
    about: '',
    maxMinutes: 40,
    freeDays: [],
    stars: 0,
    streak: 0,
    lastDay: null,
    badges: [],
    created: '2026-01-01',
  });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ]);
}
const eventsFile = async () =>
  (await fs.readFile(path.join(storage.kidFolder(KID), 'events.jsonl'), 'utf8').catch(() => ''))
    .split('\n')
    .filter(Boolean)
    .map((line) => (JSON.parse(line) as { text: string }).text)
    .join('\n');
const until = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 100 && !(await check()); i++) await new Promise((r) => setTimeout(r, 20));
};

test('adults: material is approved by itself, with the model from the settings', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'adults', model: 'opus', adultProfile: KID });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await eventsFile()).includes('approved material'));
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'approved');
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'words.json', [])).length, 1);
  assert.match(await fs.readFile(path.join(bin, 'args'), 'utf8'), /--model opus/);
  const events = await eventsFile();
  assert.match(events, /The learner approved material "Zehntel"/);
  assert.doesNotMatch(events, /was read/);
});

test('adults: an approval that fails leaves the material waiting with its result, not failed', async () => {
  await setUp();
  await fs.mkdir(path.join(storage.kidFolder(KID), 'words.json'));
  await settings.saveSettings({ mode: 'adults', adultProfile: KID });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status !== 'running');
  await until(async () => jobs.busyJobs() === 0);
  const saved = (await jobs.inbox(KID)).find((j) => j.id === job.id);
  assert.equal(saved?.status, 'waiting');
  assert.equal(saved?.result?.tasks.length, 1);
  await fs.rm(path.join(storage.kidFolder(KID), 'words.json'), { recursive: true });
  assert.equal(await jobs.approveWaiting(() => {}), 1);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'approved');
});

test('kids: the same material waits for the parents', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status !== 'running');
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'waiting');
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 0);
  assert.match(
    await eventsFile(),
    /Material "Zehntel" was read \(Mathe: Dezimalzahlen, 1 tasks\)\. It waits for the parents' approval\./,
  );
});

test('deleting a profile moves its folder to deleted/', async () => {
  await setUp();
  const to = await storage.deleteKid(KID);
  assert.ok(to.startsWith(path.join(home, 'deleted', KID + '-')));
  assert.ok((await storage.listKids()).every((k) => k.id !== KID));
  assert.equal(JSON.parse(await fs.readFile(path.join(to, 'profile.json'), 'utf8')).nickname, 'Sam');
  await assert.rejects(storage.deleteKid(KID));
});

test('a profile deleted while Claude works stays deleted', async () => {
  await setUp();
  await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await storage.deleteKid(KID);
  await until(async () => jobs.busyJobs() === 0);
  assert.equal(jobs.busyJobs(), 0);
  assert.equal(
    await fs.access(storage.kidFolder(KID)).then(
      () => true,
      () => false,
    ),
    false,
  );
});

test('adults: material that still waits (from kids mode, or after a crash) is approved at the start', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
  assert.equal(await jobs.approveWaiting(() => {}), 0, 'kids: nothing happens');
  await settings.saveSettings({ mode: 'adults', adultProfile: KID });
  assert.equal(await jobs.approveWaiting(() => {}), 1);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'approved');
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 1);
});

test('adults: material without a fitting subject goes into a new subject', async () => {
  await setUp();
  // Why: the fake Claude answers "ma", which this profile does not have.
  await storage.writeKidFile(KID, 'subjects.json', []);
  await settings.saveSettings({ mode: 'adults' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'approved');
  const done = (await jobs.inbox(KID)).find((j) => j.id === job.id);
  assert.equal(done?.status, 'approved');
  const subjects = await storage.readKidFile(KID, 'subjects.json', []);
  assert.deepEqual(
    subjects.map((s) => s.name),
    ['Dezimalzahlen'],
    'named after the first topic',
  );
  assert.equal(done?.subjectId, subjects[0].id);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', []))[0].subject, subjects[0].id);
});

test('a new subject with the name of an existing one uses that one', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'frz', name: 'Französisch', color: '#1f4fd1', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ]);
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
  await jobs.decide(KID, job.id, true, { name: 'französisch', color: '#0f8a8a' });
  assert.equal((await storage.readKidFile(KID, 'subjects.json', [])).length, 1);
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.subjectId, 'frz');
});

test('two decisions at the same time keep both new subjects, and the same material is taken over once', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  await storage.writeKidFile(KID, 'subjects.json', []);
  const a = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  const b = await jobs.addMaterialText(KID, 'Dezimalzahlen: Tausendstel und Runden', () => {});
  await until(async () => (await jobs.inbox(KID)).filter((j) => j.status === 'waiting').length === 2);
  await Promise.all([
    jobs.decide(KID, a.id, true, { name: 'Mathe', color: '#1f4fd1' }),
    jobs.decide(KID, b.id, true, { name: 'Physik', color: '#1b7f45' }),
    jobs.decide(KID, a.id, true, { name: 'Mathe', color: '#1f4fd1' }),
  ]);
  assert.deepEqual((await storage.readKidFile(KID, 'subjects.json', [])).map((s) => s.name).sort(), [
    'Mathe',
    'Physik',
  ]);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 2, 'one task per material, not three');
});

test('adults learn with the profile in the settings: kids/default for a new folder, kept when switching back', async () => {
  for (const kid of await storage.listKids()) await storage.deleteKid(kid.id);
  await settings.saveSettings({ mode: 'adults' });
  assert.equal(await adult.adultProfileId(), adult.ADULT_ID);
  assert.equal(settings.getSettings().adultProfile, adult.ADULT_ID);
  assert.equal((await storage.readKidFile(adult.ADULT_ID, 'profile.json', null as unknown as Profile)).nickname, '');
  assert.equal(await storage.readKidFile(adult.ADULT_ID, 'subjects.json', null as unknown as Subject[]), null);
  assert.deepEqual(await storage.readKidFile(adult.ADULT_ID, 'subjects.json', []), []);

  await setUp();
  await settings.saveSettings({ mode: 'adults', adultProfile: KID });
  assert.equal(await adult.adultProfileId(), KID);
  assert.ok(adult.isAdultProfile(KID));
  await settings.saveSettings({ mode: 'kids' });
  await settings.saveSettings({ mode: 'adults' });
  assert.equal(await adult.adultProfileId(), KID, 'no new, empty profile');

  await storage.deleteKid(KID);
  await fs.rm(storage.kidFolder(adult.ADULT_ID), { recursive: true, force: true });
  const [first] = await Promise.all([
    adult.adultProfileId(),
    (async () => {
      await until(async () => storage.kidExists(adult.ADULT_ID));
      await storage.writeKidFile(adult.ADULT_ID, 'subjects.json', [
        { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 1, stumblingBlocks: [], material: 0 },
      ]);
      return adult.adultProfileId();
    })(),
  ]);
  assert.equal(first, adult.ADULT_ID);
  assert.equal(settings.getSettings().adultProfile, adult.ADULT_ID);
  assert.equal(
    (await storage.readKidFile(adult.ADULT_ID, 'subjects.json', [])).length,
    1,
    'the second call does not empty the subjects',
  );
});

test('adults: material that waits in another, older profile is left alone', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
  await settings.saveSettings({ mode: 'adults', adultProfile: adult.ADULT_ID });
  await adult.adultProfileId();
  await jobs.approveWaiting(() => {});
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'waiting');
});

test("a new subject is named after Claude's suggestion, else the first topic, else «Allgemein»", async () => {
  const job = { id: 'job-1', kind: 'material', status: 'waiting', title: 'x', created: '' } as unknown as Parameters<
    typeof newSubjectName
  >[0];
  assert.equal(newSubjectName({ ...job, suggestedSubject: ' Physik ', topics: ['Kraft'] }), 'Physik');
  assert.equal(newSubjectName({ ...job, suggestedSubject: '  ', topics: [' Kraft '] }), 'Kraft');
  assert.equal(newSubjectName({ ...job, topics: [] }), 'Allgemein');
});

test("adults: a kid's material that finishes after the switch still waits for the parents", async () => {
  await setUp();
  await settings.saveSettings({ mode: 'adults', adultProfile: adult.ADULT_ID });
  await adult.adultProfileId();
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status !== 'running');
  assert.equal((await jobs.inbox(KID)).find((j) => j.id === job.id)?.status, 'waiting');
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 0);
});

test('adults: correcting the subject after the take-over moves the count and removes the subject made for it', async () => {
  const material = await import('./fakes/material.ts');
  await setUp();
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'frz', name: 'Französisch', color: '#1f4fd1', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ]);
  await settings.saveSettings({ mode: 'adults', adultProfile: KID });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'approved');
  const done = (await jobs.inbox(KID)).find((j) => j.id === job.id)!;
  assert.deepEqual(
    (await storage.readKidFile(KID, 'subjects.json', [])).map((s) => [s.name, s.material, !!s.fromMaterial]),
    [
      ['Französisch', 0, false],
      ['Dezimalzahlen', 1, true],
    ],
  );
  assert.equal(await jobs.decide(KID, job.id, true), false, 'nothing to decide any more');

  await material.correctMaterial(KID, done.materialId!, { subject: 'frz' }, true);
  assert.deepEqual(
    (await storage.readKidFile(KID, 'subjects.json', [])).map((s) => [s.id, s.material]),
    [['frz', 1]],
  );
  assert.ok((await storage.readKidFile(KID, 'tasks.json', [])).every((t) => t.subject === 'frz'));
});

test('taking over again after a half saved approval adds no words or tasks twice', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
  const waiting = (await jobs.inbox(KID)).find((j) => j.id === job.id)!;
  await jobs.decide(KID, job.id, true);
  // Why: as if the app stopped before the job was saved.
  await storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', job.id + '.json'), waiting);
  assert.equal(await jobs.decide(KID, job.id, true), true);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'words.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'subjects.json', [])).find((s) => s.id === 'ma')?.material, 1);
});

test('new subjects with the same long name get short, different ids', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  await storage.writeKidFile(KID, 'subjects.json', []);
  const ids: string[] = [];
  for (let i = 0; i < 4; i++) {
    const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel ' + i, () => {});
    await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
    // Why: the names differ only after 16 characters, where subject ids are cut.
    await jobs.decide(KID, job.id, true, { name: 'Passe compose mit ' + i, color: '' });
    ids.push((await jobs.inbox(KID)).find((j) => j.id === job.id)!.subjectId);
  }
  assert.equal(new Set(ids).size, 4);
  assert.ok(
    ids.every((id) => id.length <= 20),
    ids.join(),
  );
});

test('a half saved approval (only the words were written) gets its tasks and subject count on the second try', async () => {
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  const job = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === job.id)?.status === 'waiting');
  const waiting = (await jobs.inbox(KID)).find((j) => j.id === job.id)!;
  await jobs.decide(KID, job.id, true);
  // Why: as if the app stopped right after words.json was written.
  await storage.writeKidFile(KID, 'tasks.json', []);
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'ma', name: 'Mathe', color: '#b86d22', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ]);
  await storage.writeJson(path.join(storage.kidFolder(KID), 'inbox', job.id + '.json'), waiting);
  await jobs.decide(KID, job.id, true);
  assert.equal((await storage.readKidFile(KID, 'words.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'tasks.json', [])).length, 1);
  assert.equal((await storage.readKidFile(KID, 'subjects.json', []))[0].material, 1);
});

test('a subject made for material stays when a waiting job still uses it', async () => {
  const material = await import('./fakes/material.ts');
  await setUp();
  await settings.saveSettings({ mode: 'kids' });
  await storage.writeKidFile(KID, 'subjects.json', [
    { id: 'frz', name: 'Französisch', color: '#1f4fd1', book: '', level: 1, stumblingBlocks: [], material: 0 },
  ]);
  const a = await jobs.addMaterialText(KID, 'Dezimalzahlen: Zehntel und Hundertstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === a.id)?.status === 'waiting');
  await jobs.decide(KID, a.id, true, { name: 'Zahlen', color: '' });
  const made = (await jobs.inbox(KID)).find((j) => j.id === a.id)!;
  const b = await jobs.addMaterialText(KID, 'Dezimalzahlen: Tausendstel', () => {});
  await until(async () => (await jobs.inbox(KID)).find((j) => j.id === b.id)?.status === 'waiting');
  await material.correctMaterial(
    KID,
    (await jobs.inbox(KID)).find((j) => j.id === b.id)!.materialId!,
    { subject: made.subjectId },
    true,
  );
  await material.correctMaterial(KID, made.materialId!, { subject: 'frz' }, true);
  assert.ok(
    (await storage.readKidFile(KID, 'subjects.json', [])).some((s) => s.id === made.subjectId),
    'the waiting job keeps its subject',
  );
});
