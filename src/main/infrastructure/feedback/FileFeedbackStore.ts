import fs from 'node:fs/promises';
import path from 'node:path';

import type { FeedbackAttachments, IFeedbackStore, StoredFeedback } from '../../application/abstractions/IFeedback.ts';
import { newestSentFirst } from '../../domain/feedback/sentOrder.ts';
import { FEEDBACK_KINDS, type FeedbackRecord, TECH_DETAIL_KEYS, type TechDetail } from '../../domain/feedback/types.ts';
import { checkId, readJson, writeJson } from '../persistence/storage.ts';

const RECORD = 'feedback.json';
const SCREENSHOT = 'screenshot.png';
const LOG = 'log.txt';

const isText = (value: unknown): value is string => typeof value === 'string';

const isDetail = (value: unknown): value is TechDetail =>
  typeof value === 'object' &&
  value !== null &&
  TECH_DETAIL_KEYS.includes((value as TechDetail).key) &&
  isText((value as TechDetail).value);

function recordOf(value: unknown, id: string): FeedbackRecord | null {
  const r = value as Partial<FeedbackRecord> | null;
  const text = r?.text;
  if (!r || r.id !== id || (r.status !== 'draft' && r.status !== 'sent') || !isText(r.createdAt)) return null;
  if (!text || !FEEDBACK_KINDS.includes(text.kind) || !isText(text.title)) return null;
  const details = Array.isArray(r.details) ? r.details.filter(isDetail) : [];
  const chosen = Array.isArray(r.choices?.details) ? r.choices.details : [];
  return {
    id,
    status: r.status,
    createdAt: r.createdAt,
    ...(isText(r.sentAt) ? { sentAt: r.sentAt } : {}),
    text: {
      kind: text.kind,
      title: text.title,
      description: isText(text.description) ? text.description : '',
      steps: isText(text.steps) ? text.steps : '',
      actual: isText(text.actual) ? text.actual : '',
      expected: isText(text.expected) ? text.expected : '',
    },
    choices: {
      screenshot: r.choices?.screenshot === true,
      log: r.choices?.log === true,
      details: TECH_DETAIL_KEYS.filter((key) => chosen.includes(key)),
    },
    details,
  };
}

async function writeOrRemove(file: string, content: Buffer | string | null): Promise<void> {
  if (content) await fs.writeFile(file, content);
  else await fs.rm(file, { force: true });
}

export class FileFeedbackStore implements IFeedbackStore {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  folderOf(id: string): string {
    return path.join(this.#folder, checkId(id));
  }

  async write(record: FeedbackRecord, attachments: FeedbackAttachments): Promise<void> {
    const folder = this.folderOf(record.id);
    await fs.mkdir(folder, { recursive: true });
    await writeOrRemove(path.join(folder, SCREENSHOT), attachments.screenshot);
    await writeOrRemove(path.join(folder, LOG), attachments.log || null);
    await writeJson(path.join(folder, RECORD), record);
  }

  async read(id: string): Promise<StoredFeedback | null> {
    const folder = this.folderOf(id);
    const record = recordOf(await readJson<unknown>(path.join(folder, RECORD), null), id);
    if (!record) return null;
    // Why silent: a file removed by hand leaves the feedback without that attachment, nothing more.
    const [screenshot, log] = await Promise.all([
      record.choices.screenshot ? fs.readFile(path.join(folder, SCREENSHOT)).catch(() => null) : null,
      record.choices.log ? fs.readFile(path.join(folder, LOG), 'utf8').catch(() => '') : '',
    ]);
    return { record, attachments: { screenshot, log } };
  }

  async list(): Promise<FeedbackRecord[]> {
    // Why silent: no folder yet means no feedback yet.
    const ids = await fs.readdir(this.#folder).catch(() => [] as string[]);
    const records = await Promise.all(
      ids.filter((id) => /^[a-z0-9-]{1,40}$/.test(id)).map(async (id) => (await this.read(id))?.record ?? null),
    );
    return records.filter((r): r is FeedbackRecord => r !== null);
  }

  async remove(id: string): Promise<void> {
    await fs.rm(this.folderOf(id), { recursive: true, force: true });
  }

  async pruneSent(kept: number): Promise<void> {
    const sent = (await this.list()).filter((r) => r.status === 'sent').sort(newestSentFirst);
    for (const old of sent.slice(kept)) await this.remove(old.id);
  }
}
