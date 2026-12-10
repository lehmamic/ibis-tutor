// Why never change this file: it shipped after 1.0.0-alpha.4; a fix is a new migration.
// Why safe to run twice: entries, ids and topics are set only where missing, the topic id is fixed per subject
// (tp-<subject>-bisher), and topics.json only gains missing topics.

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
  return Array.isArray(value) ? value.filter((x): x is Item => !!x && typeof x === 'object') : [];
};

// Why fixed ids, numbered in the order of subjects.json: every run gives the same ids, and subjects that look
// alike after cleaning (e.g. "a_b" and "a-b") never share a topic.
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
  const before = { words: JSON.stringify(words), tasks: JSON.stringify(tasks), material: JSON.stringify(material) };
  const changedJobs = new Set<string>();
  const counts = { entries: 0, linked: 0, tagged: 0 };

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

  const used = new Set<string>();
  const tag = (x: Item, subject: unknown) => {
    if (typeof subject !== 'string' || !ids.has(subject)) return false;
    // Why: tagged in an earlier, interrupted run, so its topic must still be made.
    if (x.topicId === ids.get(subject)) used.add(subject);
    if (x.topicId) return false;
    x.topicId = ids.get(subject);
    used.add(subject);
    counts.tagged++;
    return true;
  };
  for (const x of [...words, ...tasks]) tag(x, x.subject);
  // Why not worksheet-check: a checked worksheet is no material of a topic.
  for (const { job } of inbox)
    if (job.status === 'approved' && job.kind !== 'worksheet-check' && tag(job, job.subjectId)) changedJobs.add(job.id);

  if (JSON.stringify(words) !== before.words) await writeJson(files.words, words);
  if (JSON.stringify(tasks) !== before.tasks) await writeJson(files.tasks, tasks);
  if (JSON.stringify(slim) !== before.material) await writeJson(files.material, slim);
  for (const { job, file } of inbox) if (changedJobs.has(job.id)) await writeJson(file, job);
  // Why topics.json last: a run stopped before it gives the same ids again, and the next run adds the topics.
  const topicsFile = path.join(folder, 'topics.json');
  const topics = await list(topicsFile);
  const missing = [...used].filter((s) => !topics.some((x) => x.id === ids.get(s)));
  if (missing.length) {
    const created = new Date().toISOString();
    // Why fromMaterial: like topics Ibis makes for material, it goes away once empty and does not keep a subject made
    // for material alive. Renaming it makes it the kid's.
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
