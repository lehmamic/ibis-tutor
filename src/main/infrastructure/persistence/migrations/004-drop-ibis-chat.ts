// Why its own copy of the journal logic and never change this file: it shipped with 1.0.0-alpha.5; a fix is a new
// migration.
// Why safe to run twice: a file already gone is fine, and an entry already the last journal line is not written again.

import fs from 'node:fs/promises';
import path from 'node:path';

import type { Migration } from './runner.ts';

async function lastJournalText(file: string): Promise<string> {
  let raw = '';
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch {
    return '';
  }
  const last = raw.trim().split('\n').at(-1) ?? '';
  try {
    const text = JSON.parse(last)?.text;
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
}

function lastMessages(raw: string): string {
  let messages: unknown;
  try {
    messages = JSON.parse(raw);
  } catch {
    return '';
  }
  if (!Array.isArray(messages)) return '';
  const lines = messages
    .filter(
      (m): m is { from: string; text: string } =>
        !!m && typeof m.text === 'string' && (m.from === 'kid' || m.from === 'ibis'),
    )
    .map((m) => `${m.from === 'kid' ? 'Kind' : 'Ibis'}: ${m.text.replace(/\s+/g, ' ').trim()}`);
  if (!messages.some((m) => m?.from === 'kid' && typeof m.text === 'string')) return '';
  const head = 'Last chat before the update (it may already be in your notes): ';
  let body = '';
  for (const line of lines.reverse()) {
    const joined = body ? line + ' | ' + body : line;
    if (head.length + joined.length <= 500) {
      body = joined;
      continue;
    }
    if (!body) {
      for (const c of Array.from(line).reverse()) {
        if (head.length + 1 + body.length + c.length > 500) break;
        body = c + body;
      }
      body = '…' + body;
    }
    break;
  }
  return body ? head + body : '';
}

export const dropIbisChat: Migration = {
  version: 4,
  name: 'remove ibis-chat.json: the Ibis panel starts empty at every app start',
  async run({ home, log }) {
    let kids: string[];
    try {
      kids = await fs.readdir(path.join(home, 'kids'));
    } catch {
      return;
    }
    for (const kid of kids) {
      if (!/^[a-z0-9-]+$/.test(kid)) continue;
      const file = path.join(home, 'kids', kid, 'ibis-chat.json');
      let raw: string;
      try {
        raw = await fs.readFile(file, 'utf8');
      } catch {
        continue;
      }
      const text = lastMessages(raw);
      const journal = path.join(home, 'kids', kid, 'journal.jsonl');
      // Why the journal first: a talk that ended without a note lived only in ibis-chat.json.
      // Why compare with the last line: the app may have stopped between journal and delete.
      if (text && (await lastJournalText(journal)) !== text) {
        await fs.appendFile(
          journal,
          JSON.stringify({ at: new Date().toISOString(), kind: 'talk', text }) + '\n',
          'utf8',
        );
      }
      await fs.rm(file, { force: true });
      log(`kids/${kid}/ibis-chat.json removed${text ? ', last messages kept in the journal' : ''}`);
    }
  },
};
