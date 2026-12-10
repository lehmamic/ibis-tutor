import crypto from 'node:crypto';
import path from 'node:path';

import { KidError } from '../../domain/KidError.ts';
import { HOME, readJson, writeJson } from '../persistence/storage.ts';

const FILE = path.join(HOME, 'parents.json');

// Why: only a salted scrypt hash is stored: scrypt is slow on purpose against guessing, and the random salt gives
// two equal passwords different fingerprints.
function fingerprint(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key.toString('hex')))),
  );
}

type ParentsFile = { salt: string; hash: string; set: string };

export async function hasPassword(): Promise<boolean> {
  const p = await readJson<ParentsFile | null>(FILE, null);
  return Boolean(p && p.hash);
}

export async function setPassword(password: unknown): Promise<void> {
  if (typeof password !== 'string' || password.length < 4)
    throw new KidError('Das Passwort braucht mindestens 4 Zeichen.');
  const salt = crypto.randomBytes(16).toString('hex');
  await writeJson(FILE, { salt, hash: await fingerprint(password, salt), set: new Date().toISOString() });
}

export async function checkPassword(password: unknown): Promise<boolean> {
  return matches(await readJson<ParentsFile | null>(FILE, null), password);
}

export const readFingerprint = (): Promise<unknown> => readJson<unknown>(FILE, null);

export async function matches(fingerprintFile: unknown, password: unknown): Promise<boolean> {
  const p = fingerprintFile as ParentsFile | null;
  if (!p || typeof p.salt !== 'string' || typeof p.hash !== 'string' || typeof password !== 'string') return false;
  const attempt = Buffer.from(await fingerprint(password, p.salt), 'hex');
  const correct = Buffer.from(p.hash, 'hex');
  // Why: timingSafeEqual always takes the same time, so the time it took tells nothing about the password.
  return attempt.length === correct.length && crypto.timingSafeEqual(attempt, correct);
}
