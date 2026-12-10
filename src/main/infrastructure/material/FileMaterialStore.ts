// FileMaterialStore.ts – What belongs to material but is no aggregate: the files in material/, the words and tasks made
// from it, and the views of the pages (material.json with what each job knows).
//
// Files uploaded together are one material (e.g. the pages of a chapter): one entry, one job, one approval.
// material.json only lists what was uploaded (file or text) and its job; subject, topic, goal, tags and status live
// in the job (inbox/<job>.json). materialList puts the two together for the pages. Every word and task made from
// material knows it by materialId and jobId.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { MATERIAL_FILE, savedName, uploadedName } from '../../../shared/contracts/material.ts';
import type { MaterialTree } from '../../../shared/views/material.ts';
import { canonicalTopic } from '../../../shared/views/topics.ts';
import type { IMaterialStore } from '../../application/abstractions/IMaterialStore.ts';
import { KidError } from '../../domain/KidError.ts';
import { materialView } from '../../domain/material/MaterialEntry.ts';
import type { MaterialEntry } from '../../domain/material/types.ts';
import { inbox } from '../jobs/JsonJobRepository.ts';
import { FSYNC, kidFolder, readKidFile, recentSessions, syncFolder, writeKidFile } from '../persistence/storage.ts';

// Each entry with what its job knows. An entry whose job file is gone (deleted by hand) shows as failed.
export async function materialList(kidId: string): Promise<MaterialEntry[]> {
  const [list, jobs] = await Promise.all([readKidFile(kidId, 'material.json', []), inbox(kidId)]);
  return list.map((e) =>
    materialView(
      e,
      jobs.find((j) => j.id === e.jobId),
    ),
  );
}

// For the parents: subject → topic → entries, each with how well the kid solves its tasks.
async function materialOverview(kidId: string): Promise<MaterialTree> {
  const [list, subjects, goals, tasks, sessions, jobs, topicList] = await Promise.all([
    materialList(kidId),
    readKidFile(kidId, 'subjects.json', []),
    readKidFile(kidId, 'goals.json', []),
    readKidFile(kidId, 'tasks.json', []),
    recentSessions(kidId, 200),
    inbox(kidId),
    readKidFile(kidId, 'topics.json', []),
  ]);
  const record: Record<string, { right: number; all: number }> = {};
  for (const s of sessions)
    for (const t of s.tasks)
      if (t.taskId) {
        const r = (record[t.taskId] ??= { right: 0, all: 0 });
        r.all++;
        if (t.correct) r.right++;
      }
  const bySubject = new Map<string, Map<string, object[]>>();
  for (const e of list.slice().sort((a, b) => b.created.localeCompare(a.created))) {
    const subject = subjects.find((s) => s.id === e.subject)?.name ?? 'Ohne Fach';
    // as in the inbox: the topic, else the one it will get on approval; tags are no topics
    const suggested = jobs.find((j) => j.id === e.jobId)?.suggestedTopic;
    const topic =
      canonicalTopic(topicList, e.topicId)?.name || (suggested ? suggested + ' (neues Thema)' : 'Allgemein');
    const done = tasks
      .filter((t) => t.materialId === e.id)
      .map((t) => record[t.id])
      .filter(Boolean);
    const all = done.reduce((n, r) => n + r.all, 0);
    const item = {
      id: e.id,
      source: e.source,
      title:
        jobs.find((j) => j.id === e.jobId)?.title ??
        (e.text?.slice(0, 40) || (e.files[0] && uploadedName(e.files[0])) || 'Material'),
      created: e.created,
      status: e.status,
      words: e.words,
      tasks: e.tasks,
      topics: e.topics,
      goal: goals.find((g) => g.id === e.goalId)?.title,
      solveRate: all ? done.reduce((n, r) => n + r.right, 0) / all : null,
    };
    const topics = bySubject.get(subject) ?? new Map<string, object[]>();
    topics.set(topic, [...(topics.get(topic) ?? []), item]);
    bySubject.set(subject, topics);
  }
  return [...bySubject.entries()].map(([subject, topics]) => ({
    subject,
    topics: [...topics.entries()].map(([topic, entries]) => ({ topic, entries })),
  })) as MaterialTree;
}

// A long name is cut before its extension, so «…_Seite_45_bis_47.pdf» stays a PDF.
const shortName = (name: string, max: number) => {
  const ext = path.extname(name).slice(0, 10);
  return name.length <= max ? name : name.slice(0, max - ext.length) + ext;
};

export const fileMaterialStore: IMaterialStore = {
  list: (kidId) => materialList(kidId),
  overview: (kidId) => materialOverview(kidId),

  async moveContent(kidId, materialId, to, tag) {
    const own = (x: { materialId?: string }) => x.materialId === materialId;
    const tasks = await readKidFile(kidId, 'tasks.json', []);
    if (tasks.some(own)) {
      for (const t of tasks)
        if (own(t)) {
          t.subject = to.subjectId;
          t.topicId = to.topicId;
        }
      await writeKidFile(kidId, 'tasks.json', tasks);
    }
    const words = await readKidFile(kidId, 'words.json', []);
    if (words.some(own)) {
      for (const w of words)
        if (own(w)) {
          w.subject = to.subjectId;
          w.topicId = to.topicId;
          if (tag) w.topic = tag;
        }
      await writeKidFile(kidId, 'words.json', words);
    }
  },

  async removeContent(kidId, materialId) {
    await writeKidFile(
      kidId,
      'tasks.json',
      (await readKidFile(kidId, 'tasks.json', [])).filter((t) => t.materialId !== materialId),
    );
    await writeKidFile(
      kidId,
      'words.json',
      (await readKidFile(kidId, 'words.json', [])).filter((w) => w.materialId !== materialId),
    );
  },

  async subjectUsed(kidId, subjectId, exceptJob) {
    const [words, tasks, jobs, sessions] = await Promise.all([
      readKidFile(kidId, 'words.json', []),
      readKidFile(kidId, 'tasks.json', []),
      inbox(kidId),
      recentSessions(kidId, 10_000),
    ]);
    return (
      [...words, ...tasks, ...sessions].some((x) => x.subject === subjectId) ||
      jobs.some((j) => j.id !== exceptJob && j.subjectId === subjectId)
    );
  },

  async stumblingBlocksGiven(kidId, subjectId, exceptJob) {
    const jobs = await inbox(kidId);
    return new Set(
      jobs
        .filter((j) => j.id !== exceptJob && j.status === 'approved' && j.subjectId === subjectId)
        .flatMap((j) => j.result?.stumblingBlocks ?? []),
    );
  },

  async saveUpload(kidId, files) {
    const names = files.map((f) => shortName(path.basename(f.name).replace(/[^\w.\-äöüÄÖÜ]/g, '_'), 80));
    const wrong = names.find((n) => !MATERIAL_FILE.test(n)); // the pages filter first: this is only the check
    if (wrong !== undefined) throw new KidError(`Nur Fotos (JPG, PNG, HEIC) oder PDF: «${wrong}» geht nicht.`);
    const folder = path.join(kidFolder(kidId), 'material');
    await fs.mkdir(folder, { recursive: true });
    const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
    const saved = names.map((n, i) => savedName(stamp, i, n)); // the same name twice in one upload stays two files
    const written: string[] = []; // only these are removed when it fails (never a file of another upload)
    const remove = () => Promise.all(written.map((n) => fs.rm(path.join(folder, n), { force: true }))).then(() => {});
    try {
      for (const [i, f] of files.entries()) {
        await fs.writeFile(path.join(folder, saved[i]), Buffer.from(f.bytes), { flag: 'wx', flush: FSYNC });
        written.push(saved[i]);
      } // never over another file
      await syncFolder(folder);
    } catch (e) {
      await remove();
      throw e;
    }
    return { names: saved, remove };
  },
};
