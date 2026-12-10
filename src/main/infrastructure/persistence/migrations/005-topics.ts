// v4 → v5: Subjects have topics (topics.json), and everything knows where it came from.
//
// Before, everything hung directly at the subject, and a word or task knew its material only by the
// title of the job (source). This migration brings every folder into the form the app expects, once,
// so the code never has to guess at runtime:
//  1. Every material job in inbox/ has its entry in material.json (older versions kept some only in the
//     inbox). An entry holds only where the material came from and its job; the job holds subject, topic,
//     goal and status (see material.ts). Fields older versions copied into the entry are left out.
//  2. Every word and task knows its job (jobId), and its material (materialId) when it came from material.
//     Older ones are matched once by the title of their job, but only when exactly one job of the subject
//     has that title. What cannot be matched keeps no jobId: it stays in practising, it just moves with no
//     material.
//  3. Each subject that has words, tasks or approved jobs gets one topic «Bisheriger Stoff» with all of
//     them; the kid can rename it, split it by moving material, or merge it later. Material still waiting
//     gets its topic when it is approved.
// Shipped with the first release that has topics (after 1.0.0-alpha.4). Never change this file once
// shipped; a fix is a new migration.
//
// Safe to run twice: entries are made only for jobs without one, ids and topics are set only where they
// are missing, the topic id is fixed per subject (tp-<subject>-bisher), and topics.json only gains the
// topics that are missing.

import fs from 'node:fs/promises';
import path from 'node:path';

import { readJson, writeJson } from '../storage.ts';
import type { Migration } from './runner.ts';

const NAME = 'Bisheriger Stoff';
type Item = Record<string, unknown>;
type Job = Item & { id: string };
const str = (x: unknown): string | undefined => (typeof x === 'string' ? x : undefined);
const list = async (file: string): Promise<Item[]> => {
  const value = await readJson<unknown>(file, []);
  return Array.isArray(value) ? value.filter((x): x is Item => !!x && typeof x === 'object') : []; // a broken file: nothing to do
};

// One fixed id per subject, the same in every run. Subjects whose ids look alike after cleaning
// (e.g. "a_b" and "a-b") get a number in the order of subjects.json, so no two share a topic.
function topicIds(subjects: string[]): Map<string, string> {
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  for (const s of subjects) {
    const base =
      'tp-' +
      (s
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'fach');
    let id = base + '-bisher';
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}-bisher`;
    taken.add(id);
    ids.set(s, id);
  }
  return ids;
}

async function readJobs(folder: string): Promise<{ job: Job; file: string }[]> {
  let names: string[] = [];
  try {
    names = (await fs.readdir(path.join(folder, 'inbox'))).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const jobs = await Promise.all(
    names.map(async (n) => ({
      job: await readJson<unknown>(path.join(folder, 'inbox', n), null),
      file: path.join(folder, 'inbox', n),
    })),
  );
  return jobs.filter(
    (x): x is { job: Job; file: string } =>
      !!x.job && typeof x.job === 'object' && typeof (x.job as Item).id === 'string',
  );
}

async function migrateKid(folder: string, log: (m: string) => void): Promise<void> {
  const subjects = [
    ...new Set(
      (await list(path.join(folder, 'subjects.json')))
        .map((s) => s.id)
        .filter((id): id is string => typeof id === 'string'),
    ),
  ];
  const ids = topicIds(subjects);
  const files = {
    words: path.join(folder, 'words.json'),
    tasks: path.join(folder, 'tasks.json'),
    material: path.join(folder, 'material.json'),
  };
  const [words, tasks, material, inbox] = await Promise.all([
    list(files.words),
    list(files.tasks),
    list(files.material),
    readJobs(folder),
  ]);
  const before = { words: JSON.stringify(words), tasks: JSON.stringify(tasks), material: JSON.stringify(material) }; // only changed files are written
  const changedJobs = new Set<string>();
  const counts = { entries: 0, linked: 0, tagged: 0 };

  // 1. An entry for every material job, holding only where it came from.
  const isMaterial = (j: Job) => (str(j.kind) ?? (j.file ? 'material' : 'exercises')) === 'material';
  for (const { job } of inbox.filter((x) => isMaterial(x.job))) {
    let entry = material.find((e) => e.jobId === job.id);
    if (!entry) {
      entry = {
        id: 'm-' + job.id,
        source: job.text ? 'text' : 'file',
        ...(str(job.file) ? { file: job.file } : {}),
        ...(str(job.text) ? { text: job.text } : {}),
        jobId: job.id,
        created: str(job.created) ?? new Date(0).toISOString(),
      };
      material.push(entry);
      counts.entries++;
    }
    if (job.materialId !== entry.id) {
      job.materialId = entry.id;
      changedJobs.add(job.id);
    }
  }
  const slim = material.map((e) =>
    typeof e.jobId === 'string'
      ? {
          id: e.id,
          source: e.source,
          ...(e.file ? { file: e.file } : {}),
          ...(e.text ? { text: e.text } : {}),
          jobId: e.jobId,
          created: e.created,
        }
      : e,
  );

  // 2. Every word and task learns its job (and material).
  const jobOfEntry = new Map(material.filter((e) => typeof e.jobId === 'string').map((e) => [e.id, e.jobId as string]));
  const byTitle = (title: unknown, subject: unknown) => {
    const found = inbox.filter(
      (x) => x.job.title === title && x.job.subjectId === subject && (str(x.job.kind) ?? '') !== 'worksheet-check',
    );
    return found.length === 1 ? found[0].job : undefined;
  };
  for (const x of [...words, ...tasks]) {
    if (typeof x.jobId === 'string') continue;
    const viaEntry = typeof x.materialId === 'string' ? jobOfEntry.get(x.materialId) : undefined;
    const job = viaEntry ? undefined : typeof x.source === 'string' ? byTitle(x.source, x.subject) : undefined;
    const jobId = viaEntry ?? job?.id;
    if (!jobId) continue;
    x.jobId = jobId;
    if (job && typeof job.materialId === 'string' && !x.materialId) x.materialId = job.materialId;
    counts.linked++;
  }

  // 3. Topics: words, tasks and approved jobs of a subject without a topic go to «Bisheriger Stoff».
  const used = new Set<string>();
  const tag = (x: Item, subject: unknown) => {
    if (typeof subject !== 'string' || !ids.has(subject)) return false;
    if (x.topicId === ids.get(subject)) used.add(subject); // tagged in an earlier, interrupted run
    if (x.topicId) return false;
    x.topicId = ids.get(subject);
    used.add(subject);
    counts.tagged++;
    return true;
  };
  for (const x of [...words, ...tasks]) tag(x, x.subject);
  // A checked worksheet is no material of a topic: it keeps none.
  for (const { job } of inbox)
    if (job.status === 'approved' && job.kind !== 'worksheet-check' && tag(job, job.subjectId)) changedJobs.add(job.id);

  if (JSON.stringify(words) !== before.words) await writeJson(files.words, words);
  if (JSON.stringify(tasks) !== before.tasks) await writeJson(files.tasks, tasks);
  if (JSON.stringify(slim) !== before.material) await writeJson(files.material, slim);
  for (const { job, file } of inbox) if (changedJobs.has(job.id)) await writeJson(file, job);
  // topics.json last: a run stopped before it gives the same ids again, and the next run adds the topics.
  const topicsFile = path.join(folder, 'topics.json');
  const topics = await list(topicsFile);
  const missing = [...used].filter((s) => !topics.some((x) => x.id === ids.get(s)));
  if (missing.length) {
    const created = new Date().toISOString();
    // Made by the app, not the kid (fromMaterial): like topics Ibis makes for material, it goes away once it is empty,
    // and it does not keep a subject made for material alive. Renaming it makes it the kid's.
    await writeJson(topicsFile, [
      ...topics,
      ...missing.map((s) => ({
        id: ids.get(s),
        subject: s,
        name: NAME,
        status: 'active',
        created,
        fromMaterial: true,
      })),
    ]);
  }
  if (counts.entries || counts.linked || counts.tagged || missing.length)
    log(
      `${path.basename(folder)}: ${counts.entries} material entries, ${counts.linked} words/tasks linked to their job, ${counts.tagged} tagged, ${missing.length} topic(s) «${NAME}»`,
    );
}

export const topics: Migration = {
  version: 5,
  name: 'subjects have topics (topics.json); words, tasks and material know their job',
  async run({ home, log }) {
    let kids: string[] = [];
    try {
      kids = (await fs.readdir(path.join(home, 'kids'))).filter((n) => /^[a-z0-9-]{1,40}$/.test(n));
    } catch {
      return;
    }
    for (const kid of kids) await migrateKid(path.join(home, 'kids', kid), log);
  },
};
